import type { VaultEnvelope, VaultModificationInfo } from '../types/vault.ts';

/**
 * Returns the current browser origin, concise device label, and ISO timestamp
 * to store inside the encrypted vault payload (zero-knowledge).
 */
export function getCurrentModificationInfo(): VaultModificationInfo {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'unknown';

  let deviceLabel: string | undefined;
  if (typeof navigator !== 'undefined' && navigator.userAgent) {
    const ua = navigator.userAgent;
    const browser = ua.includes('Edg/')
      ? 'Edge'
      : ua.includes('Chrome/')
        ? 'Chrome'
        : ua.includes('Firefox/')
          ? 'Firefox'
          : ua.includes('Safari/')
            ? 'Safari'
            : 'Browser';
    const os = /Android/i.test(ua)
      ? 'Android'
      : /iPhone|iPad|iPod/i.test(ua)
        ? 'iOS'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Mac OS X/i.test(ua)
            ? 'macOS'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'Device';
    deviceLabel = `${browser} on ${os}`;
  }

  return {
    origin,
    ...(deviceLabel ? { deviceLabel } : {}),
    modifiedAt: new Date().toISOString(),
  };
}

export interface CachedVaultSnapshot {
  lastKnownRevision: number;
  lastKnownHmac: string;
  lastKnownDriveHeadRevisionId?: string;
}

export interface RemoteDriveMetadata {
  headRevisionId?: string;
}

export type ExternalModificationReason =
  | 'revision_mismatch'
  | 'hmac_changed'
  | 'drive_head_changed';

export interface TamperCheckResult {
  modifiedExternally: boolean;
  reason?: ExternalModificationReason;
}

/**
 * Compares the remote Drive envelope & metadata against the last locally known snapshot
 * to detect unexpected external modifications or rollbacks (e.g., another device or Drive restore).
 */
export function detectExternalModification(
  localSnapshot: CachedVaultSnapshot | null | undefined,
  remoteEnvelope: Pick<VaultEnvelope, 'revision' | 'hmac'>,
  remoteMeta?: RemoteDriveMetadata,
): TamperCheckResult {
  if (!localSnapshot) {
    return { modifiedExternally: false };
  }

  if (remoteEnvelope.revision !== localSnapshot.lastKnownRevision) {
    return { modifiedExternally: true, reason: 'revision_mismatch' };
  }

  if (remoteEnvelope.hmac !== localSnapshot.lastKnownHmac) {
    return { modifiedExternally: true, reason: 'hmac_changed' };
  }

  if (
    localSnapshot.lastKnownDriveHeadRevisionId &&
    remoteMeta?.headRevisionId &&
    remoteMeta.headRevisionId !== localSnapshot.lastKnownDriveHeadRevisionId
  ) {
    return { modifiedExternally: true, reason: 'drive_head_changed' };
  }

  return { modifiedExternally: false };
}
