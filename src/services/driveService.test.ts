import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DriveServiceError,
  buildDriveMultipartBody,
  findVaultFile,
  updateVaultFile,
} from './driveService.ts';
import type { VaultEnvelope } from '../types/vault.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function sampleEnvelope(): VaultEnvelope {
  return {
    app: 'keyjar',
    formatVersion: 1,
    revision: 1,
    updatedAt: '2026-12-25T11:30:00.000Z',
    kdf: { type: 'HKDF-SHA256', salt: 'salt' },
    iv: 'iv',
    ciphertext: 'cipher',
    hmac: 'hmac',
  };
}

describe('driveService', () => {
  it('builds a valid multipart/related body with metadata and JSON payload', () => {
    const { contentType, body } = buildDriveMultipartBody(
      { name: 'vault.keyjar', mimeType: 'application/json' },
      '{"hello":"world"}',
      'test_boundary',
    );
    assert.equal(contentType, 'multipart/related; boundary=test_boundary');
    assert.ok(body.includes('--test_boundary\r\n'));
    assert.ok(body.includes('"name":"vault.keyjar"'));
    assert.ok(body.includes('{"hello":"world"}'));
    assert.ok(body.endsWith('--test_boundary--'));
  });

  it('finds vault.keyjar with Bearer auth and returns metadata', async () => {
    let capturedAuth = '';
    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      capturedAuth = new Headers(init?.headers).get('Authorization') ?? '';
      return new Response(
        JSON.stringify({
          files: [{ id: 'file-123', name: 'vault.keyjar', headRevisionId: 'head-1' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const file = await findVaultFile('tok-xyz', 'folder-1');
    assert.equal(capturedAuth, 'Bearer tok-xyz');
    assert.deepEqual(file, {
      id: 'file-123',
      name: 'vault.keyjar',
      headRevisionId: 'head-1',
    });
  });

  it('throws DriveServiceError UNAUTHORIZED on 401', async () => {
    globalThis.fetch = (async () =>
      new Response('Unauthorized', { status: 401 })) as typeof fetch;

    await assert.rejects(
      () => updateVaultFile('expired-token', 'file-123', sampleEnvelope()),
      (err: unknown) => err instanceof DriveServiceError && err.code === 'UNAUTHORIZED',
    );
  });
});
