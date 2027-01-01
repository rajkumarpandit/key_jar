import { Lock, LogOut } from 'lucide-react';
import { useState } from 'react';
import { BottomBar } from '../components/BottomBar.tsx';
import { TamperWarningModal } from '../components/TamperWarningModal.tsx';
import { UnlockMethods } from '../components/UnlockMethods.tsx';
import { isValidMasterKey } from '../crypto/keyGenerator.ts';
import { VaultCryptoError, decryptVault } from '../crypto/vaultCrypto.ts';
import {
  unlockWithBiometricWrap,
  unlockWithDevicePinWrap,
} from '../crypto/webauthn.ts';
import { getDriveAccessToken, signOutKeyJar } from '../services/authService.ts';
import {
  downloadVaultEnvelope,
  findVaultFile,
  type DriveFileMeta,
} from '../services/driveService.ts';
import {
  getCachedVaultRecord,
  saveCachedVaultRecord,
  type WrappedKeyRecord,
} from '../services/localDb.ts';
import { detectExternalModification } from '../services/tamperDetection.ts';
import { useVaultStore } from '../store/useVaultStore.ts';
import { VaultEnvelopeSchema } from '../types/vault.ts';

interface UnlockPageProps {
  driveFileIdHint: string | null;
  notice?: string | null;
}

export function UnlockPage({ driveFileIdHint, notice }: UnlockPageProps) {
  const user = useVaultStore((s) => s.user);
  const setSession = useVaultStore((s) => s.setSession);
  const setUnlockedVault = useVaultStore((s) => s.setUnlockedVault);
  const setPendingTamperLoad = useVaultStore((s) => s.setPendingTamperLoad);

  const [activeKeyForModal, setActiveKeyForModal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decryptAndLoad = async (masterKey: string) => {
    if (!user) return;
    const normalizedKey = masterKey.trim();
    if (!isValidMasterKey(normalizedKey)) {
      throw new Error('Invalid Master Key format. Expected a 50-character kjar_ key.');
    }

    const localCache = await getCachedVaultRecord(user.uid);
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;

    if (!online && localCache) {
      const vault = await decryptVault(localCache.envelope, normalizedKey);
      setUnlockedVault({
        vault,
        masterKey: normalizedKey,
        driveFileId: localCache.driveFileId,
        envelopeRevision: localCache.envelope.revision,
        lastSyncedAt: localCache.lastSyncedAt,
        syncStatus: 'offline',
      });
      return;
    }

    try {
      const token = await getDriveAccessToken(user.email ?? undefined);
      let targetFileId = driveFileIdHint ?? localCache?.driveFileId ?? null;
      if (!targetFileId) {
        const found = await findVaultFile(token);
        targetFileId = found?.id ?? null;
      }
      if (!targetFileId) {
        throw new Error('Vault file not found in Google Drive.');
      }

      const { envelope: rawEnvelope, meta } = await downloadVaultEnvelope(token, targetFileId);
      const parsedEnvelope = VaultEnvelopeSchema.safeParse(rawEnvelope);
      if (!parsedEnvelope.success) {
        throw new VaultCryptoError(
          'INVALID_ENVELOPE',
          'Vault file structure is invalid. You may restore a previous version from Google Drive Version History.',
        );
      }

      const vault = await decryptVault(parsedEnvelope.data, normalizedKey);
      const tamperCheck = detectExternalModification(localCache, parsedEnvelope.data, {
        headRevisionId: meta.headRevisionId,
      });

      if (tamperCheck.modifiedExternally) {
        setActiveKeyForModal(normalizedKey);
        setPendingTamperLoad({
          envelope: parsedEnvelope.data,
          meta: meta as DriveFileMeta,
          reason: tamperCheck.reason ?? 'external_change',
          vault,
        });
        return;
      }

      const now = new Date().toISOString();
      await saveCachedVaultRecord({
        uid: user.uid,
        envelope: parsedEnvelope.data,
        driveFileId: targetFileId,
        lastKnownRevision: parsedEnvelope.data.revision,
        lastKnownHmac: parsedEnvelope.data.hmac,
        lastKnownDriveHeadRevisionId: meta.headRevisionId,
        lastSyncedAt: now,
      });

      setUnlockedVault({
        vault,
        masterKey: normalizedKey,
        driveFileId: targetFileId,
        envelopeRevision: parsedEnvelope.data.revision,
        lastSyncedAt: now,
        syncStatus: 'synced',
      });
    } catch (err) {
      if (err instanceof VaultCryptoError) {
        if (err.code === 'TAMPERED_OR_WRONG_KEY' || err.code === 'DECRYPTION_FAILED') {
          throw new Error(
            'Decryption failed. Either the Master Key is wrong, or the vault file was altered outside PassPocket (check Google Drive Version History).',
          );
        }
        throw err;
      }
      // Network fallback to offline cache if available
      if (localCache) {
        const vault = await decryptVault(localCache.envelope, normalizedKey);
        setUnlockedVault({
          vault,
          masterKey: normalizedKey,
          driveFileId: localCache.driveFileId,
          envelopeRevision: localCache.envelope.revision,
          lastSyncedAt: localCache.lastSyncedAt,
          syncStatus: 'offline',
        });
        return;
      }
      throw err;
    }
  };

  const handleBiometricUnlock = async (record: WrappedKeyRecord) => {
    setBusy(true);
    setError(null);
    try {
      const key = await unlockWithBiometricWrap(record);
      await decryptAndLoad(key);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Biometric unlock failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePinUnlock = async (record: WrappedKeyRecord, pin: string) => {
    setBusy(true);
    setError(null);
    try {
      const key = await unlockWithDevicePinWrap(record, pin);
      await decryptAndLoad(key);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Device PIN unlock failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleKeyUnlock = async (masterKey: string) => {
    setBusy(true);
    setError(null);
    try {
      await decryptAndLoad(masterKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlock vault.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-slate-950">
      {notice && (
        <div className="bg-amber-500/15 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-center text-xs text-amber-200">
          {notice}
        </div>
      )}
      <main className="screen-pad flex flex-1 items-center justify-center">
        <TamperWarningModal masterKey={activeKeyForModal} />

      <div className="w-full max-w-md space-y-5 rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Lock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-slate-100">Unlock PassPocket</h1>
              <p className="truncate text-xs text-slate-400">{user?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await signOutKeyJar();
              setSession(null, null);
            }}
            title="Sign Out"
            aria-label="Sign Out"
            className="flex shrink-0 items-center justify-center rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
            {error}
          </div>
        )}

        <UnlockMethods
          uid={user?.uid}
          busy={busy}
          action="Unlock"
          onBiometric={handleBiometricUnlock}
          onPin={handlePinUnlock}
          onMasterKey={handleKeyUnlock}
          onMethodChange={() => setError(null)}
        />
      </div>
      </main>
      <BottomBar />
    </div>
  );
}
