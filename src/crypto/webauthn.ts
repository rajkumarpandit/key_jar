import type { WrappedKeyRecord } from '../services/localDb.ts';
import { isValidMasterKey } from './keyGenerator.ts';

const PBKDF2_ITERATIONS = 310_000;
const PRF_HKDF_INFO = new TextEncoder().encode('keyjar-webauthn-prf-v1');

interface PrfExtensionResults {
  prf?: {
    enabled?: boolean;
    results?: {
      first?: ArrayBuffer;
    };
  };
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator.credentials !== 'undefined'
  );
}

async function wrapWithAesKey(
  kek: CryptoKey,
  masterKey: string,
): Promise<{ iv: string; wrappedMasterKey: string }> {
  const iv = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(masterKey);
  const cipherBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    kek,
    encoded,
  );
  return {
    iv: toBase64(iv),
    wrappedMasterKey: toBase64(new Uint8Array(cipherBuffer)),
  };
}

async function unwrapWithAesKey(
  kek: CryptoKey,
  ivB64: string,
  wrappedB64: string,
): Promise<string> {
  const iv = fromBase64(ivB64);
  const cipherBytes = fromBase64(wrappedB64);
  const plainBuffer = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    kek,
    cipherBytes,
  );
  const masterKey = new TextDecoder().decode(plainBuffer);
  if (!isValidMasterKey(masterKey)) {
    throw new Error('Unwrapped key failed format validation.');
  }
  return masterKey;
}

async function deriveKekFromPrfOutput(
  prfBytes: ArrayBuffer,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    prfBytes,
    'HKDF',
    false,
    ['deriveKey'],
  );
  return globalThis.crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: PRF_HKDF_INFO },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function deriveKekFromPin(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Registers a WebAuthn credential with the PRF extension to wrap the Master Key locally.
 * Throws if the authenticator/browser does not support WebAuthn PRF.
 */
export async function enrollBiometricWrap(
  uid: string,
  email: string,
  displayName: string,
  masterKey: string,
): Promise<WrappedKeyRecord> {
  if (!isWebAuthnSupported()) {
    throw new Error('WebAuthn is not supported in this browser.');
  }

  const challenge = new Uint8Array(new ArrayBuffer(32));
  const salt = new Uint8Array(new ArrayBuffer(32));
  globalThis.crypto.getRandomValues(challenge);
  globalThis.crypto.getRandomValues(salt);

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'PassPocket', id: window.location.hostname },
      user: {
        id: new TextEncoder().encode(uid),
        name: email || uid,
        displayName: displayName || 'PassPocket User',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      extensions: {
        prf: { eval: { first: salt } },
      } as AuthenticationExtensionsClientInputs,
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Biometric registration was cancelled.');
  }

  const ext = credential.getClientExtensionResults() as PrfExtensionResults;
  const prfOutput = ext.prf?.results?.first;
  if (!prfOutput) {
    throw new Error(
      'This browser/authenticator does not support WebAuthn PRF key wrapping. Use a Device PIN instead.',
    );
  }

  const kek = await deriveKekFromPrfOutput(prfOutput, salt);
  const { iv, wrappedMasterKey } = await wrapWithAesKey(kek, masterKey);

  return {
    uid,
    credentialId: toBase64(new Uint8Array(credential.rawId)),
    salt: toBase64(salt),
    iv,
    wrappedMasterKey,
    mode: 'webauthn-prf',
    createdAt: new Date().toISOString(),
  };
}

/**
 * Prompts biometric/passkey verification and unwraps the locally stored Master Key.
 */
export async function unlockWithBiometricWrap(record: WrappedKeyRecord): Promise<string> {
  if (!isWebAuthnSupported()) {
    throw new Error('WebAuthn is not supported in this browser.');
  }

  const challenge = new Uint8Array(new ArrayBuffer(32));
  globalThis.crypto.getRandomValues(challenge);
  const salt = fromBase64(record.salt);
  const credId = fromBase64(record.credentialId);

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: window.location.hostname,
      allowCredentials: [{ type: 'public-key', id: credId }],
      userVerification: 'required',
      extensions: {
        prf: { eval: { first: salt } },
      } as AuthenticationExtensionsClientInputs,
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error('Biometric verification was cancelled.');
  }

  const ext = assertion.getClientExtensionResults() as PrfExtensionResults;
  const prfOutput = ext.prf?.results?.first;
  if (!prfOutput) {
    throw new Error('Biometric PRF output was unavailable. Paste your Master Key instead.');
  }

  const kek = await deriveKekFromPrfOutput(prfOutput, salt);
  return unwrapWithAesKey(kek, record.iv, record.wrappedMasterKey);
}

/**
 * Fallback local protection: wraps the Master Key using a user-chosen Device PIN via PBKDF2.
 */
export async function enrollDevicePinWrap(
  uid: string,
  pin: string,
  masterKey: string,
): Promise<WrappedKeyRecord> {
  if (pin.trim().length < 4) {
    throw new Error('Device PIN must be at least 4 characters.');
  }
  const salt = new Uint8Array(new ArrayBuffer(16));
  globalThis.crypto.getRandomValues(salt);

  const kek = await deriveKekFromPin(pin, salt);
  const { iv, wrappedMasterKey } = await wrapWithAesKey(kek, masterKey);

  return {
    uid,
    credentialId: 'device-pin',
    salt: toBase64(salt),
    iv,
    wrappedMasterKey,
    mode: 'device-pin',
    createdAt: new Date().toISOString(),
  };
}

/**
 * Unwraps the Master Key using the user's Device PIN.
 */
export async function unlockWithDevicePinWrap(
  record: WrappedKeyRecord,
  pin: string,
): Promise<string> {
  const salt = fromBase64(record.salt);
  const kek = await deriveKekFromPin(pin, salt);
  try {
    return await unwrapWithAesKey(kek, record.iv, record.wrappedMasterKey);
  } catch {
    throw new Error('Incorrect Device PIN.');
  }
}
