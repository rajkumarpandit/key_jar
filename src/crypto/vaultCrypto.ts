import {
  KeyJarVaultSchema,
  VaultEnvelopeSchema,
  type KeyJarVault,
  type VaultEnvelope,
} from '../types/vault.ts';
import { extractKeyMaterial } from './keyGenerator.ts';

const SALT_BYTE_LENGTH = 32;
const IV_BYTE_LENGTH = 12;
const ENC_INFO = new TextEncoder().encode('keyjar-v1-enc');
const MAC_INFO = new TextEncoder().encode('keyjar-v1-mac');
const CHUNK_SIZE = 0x8000;

export type VaultCryptoErrorCode =
  | 'INVALID_KEY'
  | 'INVALID_ENVELOPE'
  | 'TAMPERED_OR_WRONG_KEY'
  | 'DECRYPTION_FAILED'
  | 'INVALID_VAULT_PAYLOAD';

export class VaultCryptoError extends Error {
  readonly code: VaultCryptoErrorCode;

  constructor(code: VaultCryptoErrorCode, message: string) {
    super(message);
    this.name = 'VaultCryptoError';
    this.code = code;
  }
}

export function createEmptyVault(): KeyJarVault {
  return {
    schemaVersion: 1,
    templates: [],
    passwords: [],
    ids: [],
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Canonical string signed by HMAC-SHA256 to bind header metadata and ciphertext together.
 */
export function buildCanonicalMacInput(fields: {
  formatVersion: number;
  revision: number;
  updatedAt: string;
  kdfType: string;
  salt: string;
  iv: string;
  ciphertext: string;
}): Uint8Array<ArrayBuffer> {
  const canonical =
    `keyjar|${fields.formatVersion}|${fields.revision}|${fields.updatedAt}` +
    `|${fields.kdfType}|${fields.salt}|${fields.iv}|${fields.ciphertext}`;
  return new Uint8Array(new TextEncoder().encode(canonical));
}

/**
 * Derives domain-separated AES-256-GCM encryption and HMAC-SHA256 integrity keys
 * from the Master Key and per-envelope random salt using HKDF-SHA256.
 */
async function deriveKeys(
  masterKey: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<{ encKey: CryptoKey; macKey: CryptoKey }> {
  let ikm: Uint8Array<ArrayBuffer>;
  try {
    ikm = extractKeyMaterial(masterKey);
  } catch (err) {
    throw new VaultCryptoError(
      'INVALID_KEY',
      err instanceof Error ? err.message : 'Invalid Master Key.',
    );
  }

  const baseKey = await globalThis.crypto.subtle.importKey('raw', ikm, 'HKDF', false, [
    'deriveKey',
  ]);

  const [encKey, macKey] = await Promise.all([
    globalThis.crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt, info: ENC_INFO },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    ),
    globalThis.crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt, info: MAC_INFO },
      baseKey,
      { name: 'HMAC', hash: 'SHA-256', length: 256 },
      false,
      ['sign', 'verify'],
    ),
  ]);

  return { encKey, macKey };
}

/**
 * Encrypts a validated KeyJarVault into a signed `VaultEnvelope` with fresh random salt & IV.
 */
export async function encryptVault(
  vault: KeyJarVault,
  masterKey: string,
  previousRevision = 0,
): Promise<VaultEnvelope> {
  const parsedVault = KeyJarVaultSchema.safeParse(vault);
  if (!parsedVault.success) {
    throw new VaultCryptoError('INVALID_VAULT_PAYLOAD', 'Vault payload failed schema validation.');
  }

  const salt = new Uint8Array(new ArrayBuffer(SALT_BYTE_LENGTH));
  const iv = new Uint8Array(new ArrayBuffer(IV_BYTE_LENGTH));
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const { encKey, macKey } = await deriveKeys(masterKey, salt);

  const plaintextBytes = new TextEncoder().encode(JSON.stringify(parsedVault.data));
  const ciphertextBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    encKey,
    plaintextBytes,
  );
  const ciphertextBytes = new Uint8Array(ciphertextBuffer);

  const formatVersion = 1 as const;
  const revision = previousRevision + 1;
  const updatedAt = new Date().toISOString();
  const kdfType = 'HKDF-SHA256' as const;
  const saltB64 = bytesToBase64(salt);
  const ivB64 = bytesToBase64(iv);
  const ciphertextB64 = bytesToBase64(ciphertextBytes);

  const canonicalBytes = buildCanonicalMacInput({
    formatVersion,
    revision,
    updatedAt,
    kdfType,
    salt: saltB64,
    iv: ivB64,
    ciphertext: ciphertextB64,
  });

  const macBuffer = await globalThis.crypto.subtle.sign('HMAC', macKey, canonicalBytes);
  const hmacB64 = bytesToBase64(new Uint8Array(macBuffer));

  return {
    app: 'keyjar',
    formatVersion,
    revision,
    updatedAt,
    kdf: {
      type: kdfType,
      salt: saltB64,
    },
    iv: ivB64,
    ciphertext: ciphertextB64,
    hmac: hmacB64,
  };
}

/**
 * Verifies HMAC integrity, decrypts AES-256-GCM ciphertext, and validates the inner vault schema.
 */
export async function decryptVault(envelopeInput: unknown, masterKey: string): Promise<KeyJarVault> {
  const parsedEnvelope = VaultEnvelopeSchema.safeParse(envelopeInput);
  if (!parsedEnvelope.success) {
    throw new VaultCryptoError('INVALID_ENVELOPE', 'Vault envelope structure is invalid.');
  }

  const envelope = parsedEnvelope.data;
  let salt: Uint8Array<ArrayBuffer>;
  let iv: Uint8Array<ArrayBuffer>;
  let ciphertext: Uint8Array<ArrayBuffer>;
  let hmac: Uint8Array<ArrayBuffer>;

  try {
    salt = base64ToBytes(envelope.kdf.salt);
    iv = base64ToBytes(envelope.iv);
    ciphertext = base64ToBytes(envelope.ciphertext);
    hmac = base64ToBytes(envelope.hmac);
  } catch {
    throw new VaultCryptoError('INVALID_ENVELOPE', 'Vault envelope contains invalid Base64 data.');
  }

  const { encKey, macKey } = await deriveKeys(masterKey, salt);

  const canonicalBytes = buildCanonicalMacInput({
    formatVersion: envelope.formatVersion,
    revision: envelope.revision,
    updatedAt: envelope.updatedAt,
    kdfType: envelope.kdf.type,
    salt: envelope.kdf.salt,
    iv: envelope.iv,
    ciphertext: envelope.ciphertext,
  });

  const macValid = await globalThis.crypto.subtle.verify(
    'HMAC',
    macKey,
    hmac,
    canonicalBytes,
  );
  if (!macValid) {
    throw new VaultCryptoError(
      'TAMPERED_OR_WRONG_KEY',
      'HMAC verification failed. Wrong Master Key or vault file was modified.',
    );
  }

  let plaintextBuffer: ArrayBuffer;
  try {
    plaintextBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      encKey,
      ciphertext,
    );
  } catch {
    throw new VaultCryptoError(
      'DECRYPTION_FAILED',
      'AES-GCM decryption failed. Ciphertext or IV may be corrupted.',
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(new TextDecoder().decode(plaintextBuffer));
  } catch {
    throw new VaultCryptoError('INVALID_VAULT_PAYLOAD', 'Decrypted vault is not valid JSON.');
  }

  const parsedVault = KeyJarVaultSchema.safeParse(parsedJson);
  if (!parsedVault.success) {
    throw new VaultCryptoError(
      'INVALID_VAULT_PAYLOAD',
      'Decrypted vault JSON failed schema validation.',
    );
  }

  return parsedVault.data;
}

export interface EncryptedDraftBlob {
  salt: string;
  iv: string;
  ciphertext: string;
}

/**
 * Encrypts an arbitrary JSON-serializable draft with the Master Key so
 * half-filled form data can be cached in IndexedDB without storing plaintext.
 */
export async function encryptDraftPayload(
  payload: unknown,
  masterKey: string,
): Promise<EncryptedDraftBlob> {
  const salt = new Uint8Array(new ArrayBuffer(SALT_BYTE_LENGTH));
  const iv = new Uint8Array(new ArrayBuffer(IV_BYTE_LENGTH));
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const { encKey } = await deriveKeys(masterKey, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    encKey,
    plaintext,
  );

  return {
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

/**
 * Decrypts a draft blob created by `encryptDraftPayload`.
 */
export async function decryptDraftPayload<T>(
  blob: EncryptedDraftBlob,
  masterKey: string,
): Promise<T> {
  const salt = base64ToBytes(blob.salt);
  const iv = base64ToBytes(blob.iv);
  const ciphertext = base64ToBytes(blob.ciphertext);

  const { encKey } = await deriveKeys(masterKey, salt);
  const plainBuffer = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    encKey,
    ciphertext,
  );
  return JSON.parse(new TextDecoder().decode(plainBuffer)) as T;
}
