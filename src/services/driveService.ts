import type { VaultEnvelope } from '../types/vault.ts';

export const VAULT_FOLDER_NAME = 'KeyJar Vault';
export const VAULT_FILE_NAME = 'vault.keyjar';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const FILE_FIELDS = 'id,name,modifiedTime,headRevisionId,trashed';

export interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
  headRevisionId?: string;
  trashed?: boolean;
}

export type DriveErrorCode = 'UNAUTHORIZED' | 'NOT_FOUND' | 'NETWORK' | 'API_ERROR';

export class DriveServiceError extends Error {
  readonly code: DriveErrorCode;
  readonly status?: number;

  constructor(code: DriveErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'DriveServiceError';
    this.code = code;
    this.status = status;
  }
}

async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers });
  } catch (err) {
    throw new DriveServiceError(
      'NETWORK',
      err instanceof Error ? err.message : 'Network error communicating with Google Drive.',
    );
  }

  if (response.status === 401) {
    throw new DriveServiceError('UNAUTHORIZED', 'Google Drive access token expired or invalid.', 401);
  }
  if (response.status === 404) {
    throw new DriveServiceError('NOT_FOUND', 'Vault file or folder not found in Google Drive.', 404);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new DriveServiceError(
      'API_ERROR',
      `Google Drive API error (${response.status}): ${detail || response.statusText}`,
      response.status,
    );
  }

  return response;
}

/**
 * Builds a `multipart/related` request body for creating or updating a Drive JSON file.
 */
export function buildDriveMultipartBody(
  metadata: Record<string, unknown>,
  contentJson: string,
  boundary = 'keyjar_multipart_boundary',
): { contentType: string; body: string } {
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${contentJson}\r\n` +
    `--${boundary}--`;

  return {
    contentType: `multipart/related; boundary=${boundary}`,
    body,
  };
}

export async function findVaultFolder(accessToken: string): Promise<DriveFileMeta | null> {
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${VAULT_FOLDER_NAME}' and trashed = false`;
  const url = `${DRIVE_FILES_API}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(`files(${FILE_FIELDS})`)}&spaces=drive`;
  const res = await driveFetch(url, accessToken);
  const data = (await res.json()) as { files?: DriveFileMeta[] };
  return data.files?.[0] ?? null;
}

export async function createVaultFolder(accessToken: string): Promise<DriveFileMeta> {
  const res = await driveFetch(`${DRIVE_FILES_API}?fields=${encodeURIComponent(FILE_FIELDS)}`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: VAULT_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  return (await res.json()) as DriveFileMeta;
}

export async function ensureVaultFolder(accessToken: string): Promise<DriveFileMeta> {
  const existing = await findVaultFolder(accessToken);
  if (existing) {
    return existing;
  }
  return createVaultFolder(accessToken);
}

/**
 * Searches for `vault.keyjar` within `drive.file` scope (optionally inside `folderId`).
 */
export async function findVaultFile(
  accessToken: string,
  folderId?: string,
): Promise<DriveFileMeta | null> {
  const parts = [`name = '${VAULT_FILE_NAME}'`, 'trashed = false'];
  if (folderId) {
    parts.push(`'${folderId}' in parents`);
  }
  const q = parts.join(' and ');
  const url = `${DRIVE_FILES_API}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(`files(${FILE_FIELDS})`)}&spaces=drive`;
  const res = await driveFetch(url, accessToken);
  const data = (await res.json()) as { files?: DriveFileMeta[] };
  return data.files?.[0] ?? null;
}

/**
 * Downloads both file metadata and raw JSON envelope for `fileId`.
 */
export async function downloadVaultEnvelope(
  accessToken: string,
  fileId: string,
): Promise<{ envelope: unknown; meta: DriveFileMeta }> {
  const [metaRes, mediaRes] = await Promise.all([
    driveFetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?fields=${encodeURIComponent(FILE_FIELDS)}`, accessToken),
    driveFetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`, accessToken),
  ]);

  const meta = (await metaRes.json()) as DriveFileMeta;
  const envelope = (await mediaRes.json()) as unknown;
  return { envelope, meta };
}

/**
 * Creates `KeyJar Vault/vault.keyjar` in Google Drive with the encrypted envelope.
 */
export async function uploadNewVault(
  accessToken: string,
  envelope: VaultEnvelope,
  folderId?: string,
): Promise<{ fileId: string; meta: DriveFileMeta }> {
  const targetFolderId = folderId ?? (await ensureVaultFolder(accessToken)).id;
  const { contentType, body } = buildDriveMultipartBody(
    {
      name: VAULT_FILE_NAME,
      mimeType: 'application/json',
      parents: [targetFolderId],
    },
    JSON.stringify(envelope),
  );

  const url = `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=${encodeURIComponent(FILE_FIELDS)}`;
  const res = await driveFetch(url, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });

  const meta = (await res.json()) as DriveFileMeta;
  return { fileId: meta.id, meta };
}

/**
 * Updates an existing `vault.keyjar` file in Google Drive with a newly encrypted envelope.
 */
export async function updateVaultFile(
  accessToken: string,
  fileId: string,
  envelope: VaultEnvelope,
): Promise<DriveFileMeta> {
  const { contentType, body } = buildDriveMultipartBody(
    { name: VAULT_FILE_NAME, mimeType: 'application/json' },
    JSON.stringify(envelope),
  );

  const url = `${DRIVE_UPLOAD_API}/${encodeURIComponent(fileId)}?uploadType=multipart&fields=${encodeURIComponent(FILE_FIELDS)}`;
  const res = await driveFetch(url, accessToken, {
    method: 'PATCH',
    headers: { 'Content-Type': contentType },
    body,
  });

  return (await res.json()) as DriveFileMeta;
}
