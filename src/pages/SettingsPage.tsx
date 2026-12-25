import { Fingerprint, KeyRound, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Layout } from '../components/Layout.tsx';
import { RecoveryKeyCard } from '../components/RecoveryKeyCard.tsx';
import {
  enrollBiometricWrap,
  enrollDevicePinWrap,
  isWebAuthnSupported,
} from '../crypto/webauthn.ts';
import { signOutKeyJar } from '../services/authService.ts';
import {
  MAX_LOCK_SECONDS,
  MIN_LOCK_SECONDS,
  clampLockSeconds,
  deleteWrappedKeyRecord,
  getWrappedKeyRecord,
  saveUserSettings,
  saveWrappedKeyRecord,
  type WrappedKeyRecord,
} from '../services/localDb.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface SettingsPageProps {
  onManualSync: () => Promise<void>;
}

export function SettingsPage({ onManualSync }: SettingsPageProps) {
  const user = useVaultStore((s) => s.user);
  const masterKey = useVaultStore((s) => s.masterKey);
  const driveFileId = useVaultStore((s) => s.driveFileId);
  const envelopeRevision = useVaultStore((s) => s.envelopeRevision);
  const lastSyncedAt = useVaultStore((s) => s.lastSyncedAt);
  const settings = useVaultStore((s) => s.settings);
  const setSettings = useVaultStore((s) => s.setSettings);
  const setSession = useVaultStore((s) => s.setSession);
  const lockVault = useVaultStore((s) => s.lockVault);

  const [wrappedRecord, setWrappedRecord] = useState<WrappedKeyRecord | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [customLockInput, setCustomLockInput] = useState(String(settings.idleLockSeconds));
  const [showPinForm, setShowPinForm] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [verifyKeyInput, setVerifyKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lockNoticeTimerRef = useRef<number | null>(null);

  const showTimedLockNotice = (message: string) => {
    setLockNotice(message);
    if (lockNoticeTimerRef.current !== null) {
      window.clearTimeout(lockNoticeTimerRef.current);
    }
    lockNoticeTimerRef.current = window.setTimeout(() => {
      setLockNotice(null);
      lockNoticeTimerRef.current = null;
    }, 10_000);
  };

  useEffect(() => {
    return () => {
      if (lockNoticeTimerRef.current !== null) {
        window.clearTimeout(lockNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    getWrappedKeyRecord(user.uid).then((rec) => setWrappedRecord(rec ?? null));
  }, [user]);

  const updateGrace = async (authGraceSeconds: number) => {
    if (!user) return;
    const next = { ...settings, authGraceSeconds };
    setSettings(next);
    await saveUserSettings({ uid: user.uid, ...next });
    showTimedLockNotice('Page-entry auth grace window updated.');
  };

  const updateLockDuration = async (rawSeconds: number) => {
    if (!user) return;
    const clamped = clampLockSeconds(rawSeconds);
    const next = { ...settings, idleLockSeconds: clamped };
    setSettings(next);
    setCustomLockInput(String(clamped));
    await saveUserSettings({ uid: user.uid, ...next });
    showTimedLockNotice(`Vault auto-lock duration set to ${clamped >= 60 ? `${(clamped / 60).toFixed(clamped % 60 === 0 ? 0 : 1)} min` : `${clamped}s`}.`);
  };

  const handleCustomLockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number(customLockInput);
    if (!Number.isFinite(parsed)) return;
    await updateLockDuration(parsed);
  };

  const handleEnrollBiometric = async () => {
    if (!user || !masterKey) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const rec = await enrollBiometricWrap(
        user.uid,
        user.email ?? '',
        user.displayName ?? 'KeyJar User',
        masterKey,
      );
      await saveWrappedKeyRecord(rec);
      setWrappedRecord(rec);
      setNotice('Biometric (WebAuthn PRF) quick unlock enabled on this device.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enroll biometric unlock.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollPin = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !masterKey) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const rec = await enrollDevicePinWrap(user.uid, pinInput.trim(), masterKey);
      await saveWrappedKeyRecord(rec);
      setWrappedRecord(rec);
      setPinInput('');
      setShowPinForm(false);
      setNotice('Device PIN quick unlock enabled on this device.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set Device PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveQuickUnlock = async () => {
    if (!user) return;
    await deleteWrappedKeyRecord(user.uid);
    setWrappedRecord(null);
    setNotice('Local quick unlock removed. You will paste your Master Key to unlock.');
  };

  const handleVerifyForRecovery = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (verifyKeyInput.trim() !== masterKey) {
      setError('Master Key does not match.');
      return;
    }
    setVerifyKeyInput('');
    setShowRecovery(true);
  };

  return (
    <Layout title="Settings & Security" onSync={onManualSync}>
      <div className="space-y-5">
        {notice && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Quick Unlock (This Device)</h2>
              <p className="text-xs text-slate-400">
                {wrappedRecord
                  ? `Active: ${wrappedRecord.mode === 'webauthn-prf' ? 'Biometric (WebAuthn PRF)' : 'Device PIN'}`
                  : 'Not enrolled — Master Key required on unlock'}
              </p>
            </div>
            {wrappedRecord && (
              <button
                type="button"
                onClick={handleRemoveQuickUnlock}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {isWebAuthnSupported() && (
              <button
                type="button"
                disabled={busy}
                onClick={handleEnrollBiometric}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                <Fingerprint className="h-4 w-4" />
                Enroll Face ID / Fingerprint
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPinForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <KeyRound className="h-4 w-4" />
              Set Device PIN
            </button>
          </div>

          {showPinForm && (
            <form onSubmit={handleEnrollPin} className="flex gap-2 pt-1">
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="New PIN (4+ chars)"
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || pinInput.trim().length < 4}
                className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                Save PIN
              </button>
            </form>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">Auto-Lock & Page Gate</h2>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Page-Entry Auth Grace Window
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Strict (every entry)', value: 0 },
                { label: '30 seconds', value: 30 },
                { label: '60 seconds', value: 60 },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateGrace(opt.value)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    settings.authGraceSeconds === opt.value
                      ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              Vault Auto-Lock Duration (10s min – 10 min max, default 1 min)
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '10s', value: 10 },
                { label: '30s', value: 30 },
                { label: '1 min', value: 60 },
                { label: '2 min', value: 120 },
                { label: '5 min', value: 300 },
                { label: '10 min', value: 600 },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateLockDuration(opt.value)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    settings.idleLockSeconds === opt.value
                      ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <form onSubmit={handleCustomLockSubmit} className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="number"
                min={MIN_LOCK_SECONDS}
                max={MAX_LOCK_SECONDS}
                value={customLockInput}
                onChange={(e) => setCustomLockInput(e.target.value)}
                className="w-28 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <span className="text-xs text-slate-400">seconds (10–600)</span>
              <button
                type="submit"
                className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                Apply
              </button>
              {lockNotice && (
                <span className="text-xs font-medium text-emerald-300">{lockNotice}</span>
              )}
            </form>
          </div>
        </section>

        <section className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-300">
          <h2 className="text-sm font-semibold text-slate-100">Google Drive Vault Info</h2>
          <div>Account: {user?.email}</div>
          <div className="break-all font-mono text-slate-400">
            Drive File ID: {driveFileId ?? 'Not synced'}
          </div>
          <div>Revision: #{envelopeRevision}</div>
          <div>
            Last Synced: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'Never'}
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <h2 className="text-sm font-semibold text-slate-100">Re-export Recovery Key</h2>
          {!showRecovery ? (
            <form onSubmit={handleVerifyForRecovery} className="flex gap-2">
              <input
                type="password"
                value={verifyKeyInput}
                onChange={(e) => setVerifyKeyInput(e.target.value)}
                placeholder="Confirm Master Key (kjar_...)"
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!verifyKeyInput.trim()}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                Show Card
              </button>
            </form>
          ) : (
            masterKey && <RecoveryKeyCard masterKey={masterKey} userEmail={user?.email ?? undefined} />
          )}
        </section>

        <button
          type="button"
          onClick={async () => {
            lockVault();
            await signOutKeyJar();
            setSession(null, null);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-200 hover:bg-rose-500/20"
        >
          <LogOut className="h-4 w-4" />
          Sign Out of Google Account
        </button>
      </div>
    </Layout>
  );
}
