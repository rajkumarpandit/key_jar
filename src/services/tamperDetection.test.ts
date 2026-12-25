import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectExternalModification } from './tamperDetection.ts';

describe('detectExternalModification', () => {
  const baseline = {
    lastKnownRevision: 5,
    lastKnownHmac: 'hmac-abc',
    lastKnownDriveHeadRevisionId: 'rev-100',
  };

  it('returns false when there is no local snapshot yet (first load on device)', () => {
    const result = detectExternalModification(
      null,
      { revision: 5, hmac: 'hmac-abc' },
      { headRevisionId: 'rev-100' },
    );
    assert.deepEqual(result, { modifiedExternally: false });
  });

  it('returns false when revision, hmac, and headRevisionId all match', () => {
    const result = detectExternalModification(
      baseline,
      { revision: 5, hmac: 'hmac-abc' },
      { headRevisionId: 'rev-100' },
    );
    assert.deepEqual(result, { modifiedExternally: false });
  });

  it('flags revision mismatch (e.g., rollback or another device edit)', () => {
    const result = detectExternalModification(
      baseline,
      { revision: 4, hmac: 'hmac-abc' },
      { headRevisionId: 'rev-100' },
    );
    assert.deepEqual(result, { modifiedExternally: true, reason: 'revision_mismatch' });
  });

  it('flags hmac change even if revision number matches', () => {
    const result = detectExternalModification(
      baseline,
      { revision: 5, hmac: 'hmac-different' },
      { headRevisionId: 'rev-100' },
    );
    assert.deepEqual(result, { modifiedExternally: true, reason: 'hmac_changed' });
  });

  it('flags Drive headRevisionId change', () => {
    const result = detectExternalModification(
      baseline,
      { revision: 5, hmac: 'hmac-abc' },
      { headRevisionId: 'rev-101' },
    );
    assert.deepEqual(result, { modifiedExternally: true, reason: 'drive_head_changed' });
  });
});
