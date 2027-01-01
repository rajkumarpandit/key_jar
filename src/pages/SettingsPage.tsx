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
  DEFAULT_USER_SETTINGS,
  MAX_LOCK_SECONDS,
  MIN_LOCK_SECONDS,
  OVERRIDE_DAY_OPTIONS,
  REVEAL_SECOND_OPTIONS,
  clampLockSeconds,
  deleteWrappedKeyRecord,
  getQuickUnlockMethods,
  saveUserSettings,
  saveWrappedKeyRecord,
  type OverrideDays,
  type QuickUnlockMethods,
  type RevealSeconds,
  type WrappedKeyMode,
} from '../services/localDb.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface SettingsPageProps {
  onManualSync: () => Promise<void>;
}

export function SettingsPage({ onManualSync }: SettingsPageProps) {
  const user = useVaultStore((s) => s.user);
  const vault = useVaultStore((s) => s.vault);
  const masterKey = useVaultStore((s) => s.masterKey);
  const driveFileId = useVaultStore((s) => s.driveFileId);
  const envelopeRevision = useVaultStore((s) => s.envelopeRevision);
  const lastSyncedAt = useVaultStore((s) => s.lastSyncedAt);
  const settings = useVaultStore((s) => s.settings);
  const setSettings = useVaultStore((s) => s.setSettings);
  const saveVault = useVaultStore((s) => s.saveVault);
  const setSession = useVaultStore((s) => s.setSession);
  const lockVault = useVaultStore((s) => s.lockVault);

  const [methods, setMethods] = useState<QuickUnlockMethods>({});
  const [pinInput, setPinInput] = useState('');
  const [draftGraceSeconds, setDraftGraceSeconds] = useState(settings.authGraceSeconds);
  const [draftLockSeconds, setDraftLockSeconds] = useState(settings.idleLockSeconds);
  const [customLockInput, setCustomLockInput] = useState(String(settings.idleLockSeconds));
  const [draftRevealSeconds, setDraftRevealSeconds] = useState<RevealSeconds>(settings.revealSeconds);
  const [draftOverrideDays, setDraftOverrideDays] = useState<OverrideDays>(settings.overrideDays);
  const [confirm10sOpen, setConfirm10sOpen] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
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
    getQuickUnlockMethods(user.uid).then(setMethods);
  }, [user]);

  useEffect(() => {
    setDraftGraceSeconds(settings.authGraceSeconds);
    setDraftLockSeconds(settings.idleLockSeconds);
    setCustomLockInput(String(settings.idleLockSeconds));
    setDraftRevealSeconds(settings.revealSeconds);
    setDraftOverrideDays(settings.overrideDays);
  }, [settings]);

  const parsedCustomLock = Number(customLockInput);
  const effectiveDraftLockSeconds = Number.isFinite(parsedCustomLock)
    ? clampLockSeconds(parsedCustomLock)
    : draftLockSeconds;

  const hasUnsavedSettings =
    draftGraceSeconds !== settings.authGraceSeconds ||
    effectiveDraftLockSeconds !== settings.idleLockSeconds ||
    draftRevealSeconds !== settings.revealSeconds ||
    draftOverrideDays !== settings.overrideDays;

  const commitSecuritySettings = async () => {
    if (!user) return;
    setSavingSettings(true);
    setError(null);
    setConfirm10sOpen(false);
    try {
      const clampedLock = effectiveDraftLockSeconds;
      const differsFromDefaults =
        draftGraceSeconds !== DEFAULT_USER_SETTINGS.authGraceSeconds ||
        clampedLock !== DEFAULT_USER_SETTINGS.idleLockSeconds ||
        draftRevealSeconds !== DEFAULT_USER_SETTINGS.revealSeconds;

      const nextSettings = {
        authGraceSeconds: draftGraceSeconds,
        idleLockSeconds: clampedLock,
        revealSeconds: draftRevealSeconds,
        overrideDays: draftOverrideDays,
        overrideExpiresAt: differsFromDefaults
          ? new Date(Date.now() + draftOverrideDays * 86_400_000).toISOString()
          : undefined,
      };

      await saveUserSettings({ uid: user.uid, ...nextSettings });
      setSettings(nextSettings);
      setDraftLockSeconds(clampedLock);
      setCustomLockInput(String(clampedLock));

      if (vault) {
        await saveVault({ ...vault, settings: nextSettings });
      }

      showTimedLockNotice(
        differsFromDefaults
          ? `Saved & applied for ${draftOverrideDays} days.`
          : 'Saved & applied (defaults restored).',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save security settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSettingsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (draftRevealSeconds === 10 && settings.revealSeconds !== 10) {
      setConfirm10sOpen(true);
      return;
    }
    await commitSecuritySettings();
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
      setMethods((prev) => ({ ...prev, 'webauthn-prf': rec }));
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
      setMethods((prev) => ({ ...prev, 'device-pin': rec }));
      setPinInput('');
      setShowPinForm(false);
      setNotice('Device PIN quick unlock enabled on this device.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set Device PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveQuickUnlock = async (mode: WrappedKeyMode, label: string) => {
    if (!user) return;
    await deleteWrappedKeyRecord(user.uid, mode);
    setMethods((prev) => ({ ...prev, [mode]: undefined }));
    setNotice(`${label} quick unlock removed from this device.`);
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
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Quick Unlock (This Device)</h2>
            <p className="text-xs text-slate-400">
              Turn on one or both. The unlock screen offers every enabled method, and your Master
              Key always works.
            </p>
          </div>

          {[
            {
              mode: 'webauthn-prf' as const,
              label: 'Face ID / Fingerprint',
              icon: Fingerprint,
              available: isWebAuthnSupported() || Boolean(methods['webauthn-prf']),
              onSetUp: handleEnrollBiometric,
            },
            {
              mode: 'device-pin' as const,
              label: 'Device PIN',
              icon: KeyRound,
              available: true,
              onSetUp: () => setShowPinForm((v) => !v),
            },
          ]
            .filter((option) => option.available)
            .map(({ mode, label, icon: Icon, onSetUp }) => {
              const enabled = Boolean(methods[mode]);
              return (
                <div
                  key={mode}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-sky-400" />
                    <div>
                      <div className="text-xs font-medium text-slate-200">{label}</div>
                      <div className={`text-[11px] ${enabled ? 'text-emerald-300' : 'text-slate-500'}`}>
                        {enabled ? 'Enabled' : 'Not set up'}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onSetUp}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                    >
                      {enabled ? 'Change' : 'Set up'}
                    </button>
                    {enabled && (
                      <button
                        type="button"
                        onClick={() => handleRemoveQuickUnlock(mode, label)}
                        aria-label={`Remove ${label}`}
                        className="flex items-center justify-center rounded-lg border border-slate-700 px-2.5 py-1.5 text-rose-300 hover:bg-slate-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

          {showPinForm && (
            <form onSubmit={handleEnrollPin} className="flex gap-2 pt-1">
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="New PIN (4+ chars)"
                className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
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

        <form
          onSubmit={handleSaveSettingsSubmit}
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-100">Auto-Lock &amp; Page Gate</h2>
            </div>
            {settings.overrideExpiresAt && (
              <span className="text-[11px] text-amber-300">
                Reverts {new Date(settings.overrideExpiresAt).toLocaleDateString()}
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Page-Entry Auth Grace Window
            </label>
            <p className="text-xs text-slate-500">
              How long a recent vault unlock can satisfy the verification prompt when you open
              Password Manager, ID Manager or Password Templates. Strict asks every time.
              This does not lock the vault.
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Strict (every entry)', value: 0 },
                { label: '30 seconds', value: 30 },
                { label: '60 seconds', value: 60 },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setDraftGraceSeconds(opt.value);
                    setConfirm10sOpen(false);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    draftGraceSeconds === opt.value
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
              Vault Inactivity Lock (10s min – 10 min max, default 1 min)
            </label>
            <p className="text-xs text-slate-500">
              Locks the whole vault after no typing, tapping, scrolling or pointer activity.
              Active use restarts the countdown, so you will not be locked while entering a form.
            </p>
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
                  onClick={() => {
                    setDraftLockSeconds(opt.value);
                    setCustomLockInput(String(opt.value));
                    setConfirm10sOpen(false);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    effectiveDraftLockSeconds === opt.value
                      ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="number"
                min={MIN_LOCK_SECONDS}
                max={MAX_LOCK_SECONDS}
                value={customLockInput}
                onChange={(e) => {
                  setCustomLockInput(e.target.value);
                  setConfirm10sOpen(false);
                }}
                className="w-28 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <span className="text-xs text-slate-400">seconds (10–600)</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Sensitive Value Reveal Duration (default 3s)
            </label>
            <div className="flex flex-wrap gap-2">
              {REVEAL_SECOND_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setDraftRevealSeconds(sec);
                    setConfirm10sOpen(false);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    draftRevealSeconds === sec
                      ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {sec} seconds
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Keep Custom Settings For (auto-reverts to defaults after)
            </label>
            <div className="flex flex-wrap gap-2">
              {OVERRIDE_DAY_OPTIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => {
                    setDraftOverrideDays(days);
                    setConfirm10sOpen(false);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    draftOverrideDays === days
                      ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {days} days
                </button>
              ))}
            </div>
          </div>

          {confirm10sOpen && (
            <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              <p className="font-medium">
                Are you sure? Keeping sensitive values visible for 10 seconds increases
                shoulder-surfing risk.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirm10sOpen(false)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={commitSecuritySettings}
                  className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {savingSettings ? 'Saving…' : 'Yes, Save 10s'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={savingSettings || !hasUnsavedSettings}
              className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingSettings ? 'Saving…' : 'Save'}
            </button>
            {hasUnsavedSettings && !lockNotice && (
              <span className="text-xs text-amber-300">Unsaved changes — click Save to apply</span>
            )}
            {lockNotice && (
              <span className="text-xs font-medium text-emerald-300">{lockNotice}</span>
            )}
          </div>
        </form>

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
