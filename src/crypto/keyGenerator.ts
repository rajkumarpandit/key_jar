/**
 * Master Encryption Key generator and validator for KeyJar.
 *
 * Format: `kjar_` + 45 unbiased Base58 characters (50 characters total, ~263.6 bits entropy).
 * Base58 omits visually ambiguous characters (`0`, `O`, `I`, `l`).
 */

export const MASTER_KEY_PREFIX = 'kjar_';
export const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const MASTER_KEY_BODY_LENGTH = 45;
export const MASTER_KEY_TOTAL_LENGTH = MASTER_KEY_PREFIX.length + MASTER_KEY_BODY_LENGTH;

const BASE58_REGEX = new RegExp(`^${MASTER_KEY_PREFIX}[${BASE58_ALPHABET}]{${MASTER_KEY_BODY_LENGTH}}$`);

// Largest multiple of 58 <= 256 (58 * 4 = 232) to eliminate modulo bias via rejection sampling.
const REJECTION_LIMIT = Math.floor(256 / BASE58_ALPHABET.length) * BASE58_ALPHABET.length;

/**
 * Generates a cryptographically random `kjar_...` Master Encryption Key
 * using `crypto.getRandomValues()` with rejection sampling.
 */
export function generateMasterKey(): string {
  const chars: string[] = [];
  const buf = new Uint8Array(64);

  while (chars.length < MASTER_KEY_BODY_LENGTH) {
    globalThis.crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && chars.length < MASTER_KEY_BODY_LENGTH; i++) {
      const byte = buf[i];
      if (byte < REJECTION_LIMIT) {
        chars.push(BASE58_ALPHABET[byte % BASE58_ALPHABET.length]);
      }
    }
  }

  return `${MASTER_KEY_PREFIX}${chars.join('')}`;
}

/**
 * Validates that a string is a well-formed `kjar_...` Master Encryption Key.
 */
export function isValidMasterKey(key: string): boolean {
  return BASE58_REGEX.test(key.trim());
}

/**
 * Extracts UTF-8 Initial Key Material (IKM) from a validated Master Key
 * after stripping the `kjar_` prefix.
 */
export function extractKeyMaterial(key: string): Uint8Array<ArrayBuffer> {
  const normalized = key.trim();
  if (!isValidMasterKey(normalized)) {
    throw new Error('Invalid Master Key format. Expected a 50-character kjar_ Base58 key.');
  }
  const secretPart = normalized.slice(MASTER_KEY_PREFIX.length);
  const encoded = new TextEncoder().encode(secretPart);
  return new Uint8Array(encoded);
}
