import { AlertTriangle, CheckCircle2, Fingerprint, KeyRound, RefreshCw } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { RecoveryKeyCard } from '../components/RecoveryKeyCard.tsx';
import { generateMasterKey } from '../crypto/keyGenerator.ts';
import { createEmptyVault, encryptVault } from '../crypto/vaultCrypto.ts';
import {
  enrollBiometricWrap,
  enrollDevicePinWrap,
  isWebAuthnSupported,
} from '../crypto/webauthn.ts';
import {
  getDriveAccessToken,
  markVaultInitialized,
  signOutKeyJar,
} from '../services/authService.ts';
import { uploadNewVault } from '../services/driveService.ts';
import {
  clearWrappedKeyRecords,
  saveCachedVaultRecord,
  saveWrappedKeyRecord,
  type WrappedKeyRecord,
} from '../services/localDb.ts';
import { getCurrentModificationInfo } from '../services/tamperDetection.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface OnboardingPageProps {
  onRecheckDrive: () => Promise<void>;
}

function optionClass(selected: boolean): string {
  return `inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
    selected
      ? 'border-sky-500 bg-sky-500/15 text-sky-300'
      : 'border-slate-700 bg-slate-950 text-slate-400'
  }`;
}

export function OnboardingPage({ onRecheckDrive }: OnboardingPageProps) {
  const user = useVaultStore((s) => s.user);
  const vaultMissingInDrive = useVaultStore((s) => s.vaultMissingInDrive);
  const setVaultMissingInDrive = useVaultStore((s) => s.setVaultMissingInDrive);
  const setUnlockedVault = useVaultStore((s) => s.setUnlockedVault);
  const setSession = useVaultStore((s) => s.setSession);

  const [masterKey] = useState<string>(() => generateMasterKey());
  const [acknowledged, setAcknowledged] = useState(false);
  const [lastSixInput, setLastSixInput] = useState('');
  const [useBiometric, setUseBiometric] = useState(false);
  const [usePin, setUsePin] = useState(false);
  const [devicePin, setDevicePin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const expectedLastSix = useMemo(() => masterKey.slice(-6), [masterKey]);
  const webAuthnOk = isWebAuthnSupported();

  const handleCompleteSetup = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    if (!acknowledged) {
      setError('Please confirm that you have safely saved your Master Key.');
      return;
    }
    if (lastSixInput.trim() !== expectedLastSix) {
      setError('The last 6 characters do not match your generated Master Key.');
      return;
    }
    if (usePin && devicePin.trim().length < 4) {
      setError('Device PIN must be at least 4 characters.');
      return;
    }

    setBusy(true);
    try {
      const emptyVault = {
        ...createEmptyVault(),
        lastModifiedBy: getCurrentModificationInfo(),
      };
      const envelope = await encryptVault(emptyVault, masterKey, 0);
      const token = await getDriveAccessToken(user.email ?? undefined);

      // Enroll before uploading, so a failed biometric prompt leaves nothing behind in Drive.
      const quickUnlock: WrappedKeyRecord[] = [];
      if (useBiometric) {
        quickUnlock.push(
          await enrollBiometricWrap(
            user.uid,
            user.email ?? '',
            user.displayName ?? 'PassPocket User',
            masterKey,
          ),
        );
      }
      if (usePin) {
        quickUnlock.push(await enrollDevicePinWrap(user.uid, devicePin.trim(), masterKey));
      }

      const { fileId, meta } = await uploadNewVault(token, envelope);
      const now = new Date().toISOString();

      await saveCachedVaultRecord({
        uid: user.uid,
        envelope,
        driveFileId: fileId,
        lastKnownRevision: envelope.revision,
        lastKnownHmac: envelope.hmac,
        lastKnownDriveHeadRevisionId: meta.headRevisionId,
        lastSyncedAt: now,
      });

      // Methods left over from an earlier vault would wrap the wrong key.
      await clearWrappedKeyRecords(user.uid);
      for (const record of quickUnlock) {
        await saveWrappedKeyRecord(record);
      }

      await markVaultInitialized(user.uid);
      setUnlockedVault({
        vault: emptyVault,
        masterKey,
        driveFileId: fileId,
        envelopeRevision: envelope.revision,
        lastSyncedAt: now,
        syncStatus: 'synced',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize vault.');
    } finally {
      setBusy(false);
    }
  };

  if (vaultMissingInDrive) {
    return (
      <main className="screen-pad flex min-h-dvh items-center justify-center bg-slate-950">
        <div className="w-full max-w-lg space-y-5 rounded-2xl border border-amber-500/40 bg-slate-900 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-amber-200">
                Vault Not Found in Google Drive
              </h1>
              <p className="text-xs leading-relaxed text-slate-300">
                Your account previously initialized a PassPocket vault, but{' '}
                <span className="font-mono text-slate-100">KeyJar Vault/vault.keyjar</span> was not
                found in Drive. If it was deleted recently, Google Drive{' '}
                <strong>Trash keeps deleted files for 30 days</strong>—you can restore it there and
                re-check.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onRecheckDrive}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              <RefreshCw className="h-4 w-4" />
              Re-check Google Drive
            </button>
            <button
              type="button"
              onClick={() => setVaultMissingInDrive(false)}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              Create Brand-New Vault
            </button>
          </div>

          <button
            type="button"
            onClick={async () => {
              await signOutKeyJar();
              setSession(null, null);
            }}
            className="w-full text-center text-xs text-slate-400 hover:text-slate-200"
          >
            Sign Out ({user?.email})
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="screen-pad min-h-dvh bg-slate-950">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-sky-400">First-Time Vault Setup</h1>
          <p className="text-sm text-slate-400">
            Save your Master Encryption Key offline before creating{' '}
            <span className="font-mono text-slate-300">KeyJar Vault/vault.keyjar</span>.
          </p>
        </div>

        <RecoveryKeyCard masterKey={masterKey} userEmail={user?.email ?? undefined} />

        <form
          onSubmit={handleCompleteSetup}
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
        >
          <label className="flex items-start gap-3 text-xs leading-relaxed text-slate-200">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-sky-500"
            />
            <span>
              I understand that PassPocket cannot recover my Master Key if I lose it, and I have saved
              it safely.
            </span>
          </label>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Confirm the <strong>last 6 characters</strong> of your Master Key:
            </label>
            <input
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              value={lastSixInput}
              onChange={(e) => setLastSixInput(e.target.value)}
              maxLength={6}
              placeholder="e.g. nW7eX1"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2 pt-1">
            <span className="block text-xs font-medium text-slate-300">
              Optional: Local Quick Unlock on This Device (choose one or both)
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                aria-pressed={!useBiometric && !usePin}
                onClick={() => {
                  setUseBiometric(false);
                  setUsePin(false);
                }}
                className={optionClass(!useBiometric && !usePin)}
              >
                Paste Key Each Time
              </button>
              {webAuthnOk && (
                <button
                  type="button"
                  aria-pressed={useBiometric}
                  onClick={() => setUseBiometric((v) => !v)}
                  className={optionClass(useBiometric)}
                >
                  <Fingerprint className="h-3.5 w-3.5" />
                  Biometric (PRF)
                </button>
              )}
              <button
                type="button"
                aria-pressed={usePin}
                onClick={() => setUsePin((v) => !v)}
                className={optionClass(usePin)}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Device PIN
              </button>
            </div>

            {usePin && (
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={devicePin}
                onChange={(e) => setDevicePin(e.target.value)}
                placeholder="Choose a Device PIN (4+ chars)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {busy ? 'Creating Encrypted Vault…' : 'Create Encrypted Vault in Drive'}
          </button>
        </form>
      </div>
    </main>
  );
}
