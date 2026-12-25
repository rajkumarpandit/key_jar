import { AlertTriangle } from 'lucide-react';
import { saveCachedVaultRecord } from '../services/localDb.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface TamperWarningModalProps {
  masterKey: string;
}

/**
 * Prompts the user when `vault.keyjar` decrypted cleanly but metadata/revision
 * indicates it was modified outside this device or restored from an older revision.
 */
export function TamperWarningModal({ masterKey }: TamperWarningModalProps) {
  const user = useVaultStore((s) => s.user);
  const pending = useVaultStore((s) => s.pendingTamperLoad);
  const setPendingTamperLoad = useVaultStore((s) => s.setPendingTamperLoad);
  const setUnlockedVault = useVaultStore((s) => s.setUnlockedVault);
  const lockVault = useVaultStore((s) => s.lockVault);

  if (!pending || !user) return null;

  const handleAccept = async () => {
    const now = new Date().toISOString();
    await saveCachedVaultRecord({
      uid: user.uid,
      envelope: pending.envelope,
      driveFileId: pending.meta.id,
      lastKnownRevision: pending.envelope.revision,
      lastKnownHmac: pending.envelope.hmac,
      lastKnownDriveHeadRevisionId: pending.meta.headRevisionId,
      lastSyncedAt: now,
    });
    setUnlockedVault({
      vault: pending.vault,
      masterKey,
      driveFileId: pending.meta.id,
      envelopeRevision: pending.envelope.revision,
      lastSyncedAt: now,
      syncStatus: 'synced',
    });
    setPendingTamperLoad(null);
  };

  const handleCancel = () => {
    setPendingTamperLoad(null);
    lockVault();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-amber-500/40 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-amber-500/15 p-2.5 text-amber-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-amber-200">
              Vault Modified Outside PassPocket
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              This vault file appears to have been modified outside this device/app (
              <span className="font-mono text-amber-300">{pending.reason}</span>). Do you want to
              load this version?
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400">
          <div>Remote Revision: #{pending.envelope.revision}</div>
          <div>Updated At: {new Date(pending.envelope.updatedAt).toLocaleString()}</div>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={handleCancel}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            Cancel & Stay Locked
          </button>
          <button
            type="button"
            onClick={handleAccept}
            className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Load This Version
          </button>
        </div>
      </div>
    </div>
  );
}
