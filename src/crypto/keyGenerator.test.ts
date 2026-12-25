import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE58_ALPHABET,
  MASTER_KEY_PREFIX,
  MASTER_KEY_TOTAL_LENGTH,
  extractKeyMaterial,
  generateMasterKey,
  isValidMasterKey,
} from './keyGenerator.ts';

describe('keyGenerator', () => {
  it('generates a 50-character kjar_ Base58 key without look-alike characters', () => {
    const keys = Array.from({ length: 50 }, () => generateMasterKey());
    const unique = new Set(keys);
    assert.equal(unique.size, 50);

    for (const key of keys) {
      assert.equal(key.startsWith(MASTER_KEY_PREFIX), true);
      assert.equal(key.length, MASTER_KEY_TOTAL_LENGTH);
      assert.equal(isValidMasterKey(key), true);
      const body = key.slice(MASTER_KEY_PREFIX.length);
      assert.doesNotMatch(body, /[0OIl]/);
      for (const ch of body) {
        assert.equal(BASE58_ALPHABET.includes(ch), true);
      }
    }
  });

  it('validates keys strictly and trims surrounding whitespace', () => {
    const valid = generateMasterKey();
    assert.equal(isValidMasterKey(`  ${valid}  `), true);
    assert.equal(isValidMasterKey(valid.replace('kjar_', 'test_')), false);
    assert.equal(isValidMasterKey(valid.slice(0, -1)), false);
    assert.equal(isValidMasterKey(`${valid.slice(0, -1)}0`), false);
    assert.equal(isValidMasterKey(`${valid.slice(0, -1)}O`), false);
    assert.equal(isValidMasterKey(`${valid.slice(0, -1)}I`), false);
    assert.equal(isValidMasterKey(`${valid.slice(0, -1)}l`), false);
  });

  it('extracts 45-byte key material after stripping prefix and throws on invalid keys', () => {
    const valid = generateMasterKey();
    const ikm = extractKeyMaterial(valid);
    assert.ok(ikm instanceof Uint8Array);
    assert.equal(ikm.byteLength, 45);
    assert.throws(() => extractKeyMaterial('bad_key'));
  });
});
