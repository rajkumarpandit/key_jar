import { Fingerprint, KeyRound, Lock, LogOut } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { TamperWarningModal } from '../components/TamperWarningModal.tsx';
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
  getWrappedKeyRecord,
  saveCachedVaultRecord,
  type WrappedKeyRecord,
} from '../services/localDb.ts';
import { detectExternalModification } from '../services/tamperDetection.ts';
import { useVaultStore } from '../store/useVaultStore.ts';
import { VaultEnvelopeSchema } from '../types/vault.ts';

interface UnlockPageProps {
  driveFileIdHint: string | null;
}

export function UnlockPage({ driveFileIdHint }: UnlockPageProps) {
  const user = useVaultStore((s) => s.user);
  const setSession = useVaultStore((s) => s.setSession);
  const setUnlockedVault = useVaultStore((s) => s.setUnlockedVault);
  const setPendingTamperLoad = useVaultStore((s) => s.setPendingTamperLoad);

  const [wrappedRecord, setWrappedRecord] = useState<WrappedKeyRecord | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [activeKeyForModal, setActiveKeyForModal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    getWrappedKeyRecord(user.uid).then((rec) => {
      setWrappedRecord(rec ?? null);
      if (!rec) setShowKeyInput(true);
    });
  }, [user]);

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

  const handleBiometricUnlock = async () => {
    if (!wrappedRecord) return;
    setBusy(true);
    setError(null);
    try {
      const key = await unlockWithBiometricWrap(wrappedRecord);
      await decryptAndLoad(key);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Biometric unlock failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePinUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!wrappedRecord) return;
    setBusy(true);
    setError(null);
    try {
      const key = await unlockWithDevicePinWrap(wrappedRecord, pinInput);
      await decryptAndLoad(key);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Device PIN unlock failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleKeyUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await decryptAndLoad(keyInput);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlock vault.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <TamperWarningModal masterKey={activeKeyForModal} />

      <div className="w-full max-w-md space-y-5 rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-100">Unlock PassPocket</h1>
              <p className="text-xs text-slate-400">{user?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await signOutKeyJar();
              setSession(null, null);
            }}
            title="Sign Out"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
            {error}
          </div>
        )}

        {!showKeyInput && wrappedRecord?.mode === 'webauthn-prf' && (
          <button
            type="button"
            disabled={busy}
            onClick={handleBiometricUnlock}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            <Fingerprint className="h-5 w-5" />
            {busy ? 'Unlocking…' : 'Unlock with Face ID / Fingerprint'}
          </button>
        )}

        {!showKeyInput && wrappedRecord?.mode === 'device-pin' && (
          <form onSubmit={handlePinUnlock} className="space-y-3">
            <label className="block text-xs font-medium text-slate-300">Enter Device PIN</label>
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="••••"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              disabled={busy || !pinInput}
              className="w-full rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              {busy ? 'Unlocking…' : 'Unlock with PIN'}
            </button>
          </form>
        )}

        {showKeyInput && (
          <form onSubmit={handleKeyUnlock} className="space-y-3">
            <label className="block text-xs font-medium text-slate-300">
              Paste Master Key (<span className="font-mono">kjar_...</span>)
            </label>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="kjar_..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              disabled={busy || !keyInput.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {busy ? 'Decrypting Vault…' : 'Unlock Vault'}
            </button>
          </form>
        )}

        {wrappedRecord && (
          <button
            type="button"
            onClick={() => {
              setShowKeyInput((v) => !v);
              setError(null);
            }}
            className="w-full text-center text-xs text-sky-400 hover:underline"
          >
            {showKeyInput ? 'Use Biometric / PIN instead' : 'Paste Master Key instead'}
          </button>
        )}
      </div>
    </main>
  );
}
