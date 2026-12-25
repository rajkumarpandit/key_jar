import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateMasterKey } from './keyGenerator.ts';
import {
  VaultCryptoError,
  createEmptyVault,
  decryptVault,
  encryptVault,
} from './vaultCrypto.ts';
import type { KeyJarVault } from '../types/vault.ts';

function sampleVault(): KeyJarVault {
  const now = '2026-12-20T12:00:00.000Z';
  return {
    schemaVersion: 1,
    templates: [
      { id: 't1', pseudoName: 'monyy_key', password: '', updatedAt: now },
      { id: 't2', pseudoName: 'my_generic', password: '123', updatedAt: now },
    ],
    passwords: [
      {
        id: 'p1',
        serviceApp: 'GitHub',
        keyUsername: 'rajkumarpandit',
        password: 'monyy_key',
        linkedEmail: 'raj@example.com',
        dateCreated: '2026-01-01',
        expiryDate: '2026-12-31',
        linkedUrl: 'https://github.com',
        remarks: 'Personal dev account',
        updatedAt: now,
      },
    ],
    ids: [
      {
        id: 'i1',
        serviceName: 'PAN',
        idNumber: 'ABCDE1234F',
        issueDate: '2020-05-01',
        updatedAt: now,
      },
    ],
  };
}

describe('vaultCrypto', () => {
  it('round-trips an empty vault and a populated vault', async () => {
    const key = generateMasterKey();

    const empty = createEmptyVault();
    const emptyEnv = await encryptVault(empty, key);
    assert.equal(emptyEnv.revision, 1);
    assert.deepEqual(await decryptVault(emptyEnv, key), empty);

    const populated = sampleVault();
    const popEnv = await encryptVault(populated, key, 4);
    assert.equal(popEnv.revision, 5);
    assert.deepEqual(await decryptVault(popEnv, key), populated);
  });

  it('rejects decryption with a wrong Master Key', async () => {
    const key1 = generateMasterKey();
    const key2 = generateMasterKey();
    const envelope = await encryptVault(sampleVault(), key1);

    await assert.rejects(
      () => decryptVault(envelope, key2),
      (err: unknown) => err instanceof VaultCryptoError && err.code === 'TAMPERED_OR_WRONG_KEY',
    );
  });

  it('detects tampered ciphertext via HMAC', async () => {
    const key = generateMasterKey();
    const envelope = await encryptVault(sampleVault(), key);

    const flippedChar = envelope.ciphertext[0] === 'A' ? 'B' : 'A';
    const tampered = {
      ...envelope,
      ciphertext: flippedChar + envelope.ciphertext.slice(1),
    };

    await assert.rejects(
      () => decryptVault(tampered, key),
      (err: unknown) => err instanceof VaultCryptoError && err.code === 'TAMPERED_OR_WRONG_KEY',
    );
  });

  it('detects tampered envelope header metadata (revision) via HMAC', async () => {
    const key = generateMasterKey();
    const envelope = await encryptVault(sampleVault(), key, 10);

    const tampered = {
      ...envelope,
      revision: 9,
    };

    await assert.rejects(
      () => decryptVault(tampered, key),
      (err: unknown) => err instanceof VaultCryptoError && err.code === 'TAMPERED_OR_WRONG_KEY',
    );
  });

  it('uses a fresh random salt and IV on every encryption', async () => {
    const key = generateMasterKey();
    const vault = sampleVault();

    const env1 = await encryptVault(vault, key, 0);
    const env2 = await encryptVault(vault, key, env1.revision);

    assert.notEqual(env1.iv, env2.iv);
    assert.notEqual(env1.kdf.salt, env2.kdf.salt);
    assert.notEqual(env1.ciphertext, env2.ciphertext);
    assert.notEqual(env1.hmac, env2.hmac);
    assert.equal(env2.revision, 2);
  });

  it('rejects malformed envelopes', async () => {
    const key = generateMasterKey();
    await assert.rejects(
      () => decryptVault({ app: 'other' }, key),
      (err: unknown) => err instanceof VaultCryptoError && err.code === 'INVALID_ENVELOPE',
    );
  });
});
