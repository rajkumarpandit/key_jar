import type { VaultEnvelope } from '../types/vault.ts';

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
