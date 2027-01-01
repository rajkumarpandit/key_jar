import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  toQuickUnlockMethods,
  withQuickUnlockMethod,
  withoutQuickUnlockMethod,
  type WrappedKeyMode,
  type WrappedKeyRecord,
} from './localDb.ts';

function record(mode: WrappedKeyMode, iv = 'iv'): WrappedKeyRecord {
  return {
    uid: 'u1',
    credentialId: mode,
    salt: 's',
    iv,
    wrappedMasterKey: 'w',
    mode,
    createdAt: '2026-12-26T00:00:00.000Z',
  };
}

describe('quick unlock methods', () => {
  it('keeps a legacy single PIN record when biometric is added', () => {
    const next = withQuickUnlockMethod(record('device-pin'), record('webauthn-prf'));
    assert.deepEqual(Object.keys(toQuickUnlockMethods(next)).sort(), [
      'device-pin',
      'webauthn-prf',
    ]);
  });

  it('replaces only the method being changed', () => {
    const both = withQuickUnlockMethod(record('device-pin'), record('webauthn-prf'));
    const methods = toQuickUnlockMethods(
      withQuickUnlockMethod(both, record('device-pin', 'new-iv')),
    );
    assert.equal(methods['device-pin']?.iv, 'new-iv');
    assert.equal(methods['webauthn-prf']?.iv, 'iv');
  });

  it('removes one method at a time and drops the entry after the last', () => {
    const both = withQuickUnlockMethod(record('device-pin'), record('webauthn-prf'));
    const pinOnly = withoutQuickUnlockMethod(both, 'webauthn-prf');
    assert.deepEqual(Object.keys(toQuickUnlockMethods(pinOnly)), ['device-pin']);
    assert.equal(withoutQuickUnlockMethod(pinOnly, 'device-pin'), undefined);
  });
});
