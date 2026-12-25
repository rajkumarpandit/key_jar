import { Fingerprint, KeyRound, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  unlockWithBiometricWrap,
  unlockWithDevicePinWrap,
} from '../crypto/webauthn.ts';
import { getWrappedKeyRecord, type WrappedKeyRecord } from '../services/localDb.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface AuthGateProps {
  pageTitle: string;
  children: ReactNode;
}

/**
 * Page-Entry Auth Gate for Pages 1, 2, and 3.
 * Checks the configured grace window (`authGraceSeconds`, 0 = strict every entry)
 * and prompts Biometric / Device PIN or Master Key verification when expired.
 */
export function AuthGate({ pageTitle, children }: AuthGateProps) {
  const user = useVaultStore((s) => s.user);
  const masterKey = useVaultStore((s) => s.masterKey);
  const lastPageAuthAt = useVaultStore((s) => s.lastPageAuthAt);
  const settings = useVaultStore((s) => s.settings);
  const markPageAuthenticated = useVaultStore((s) => s.markPageAuthenticated);
  const setRoute = useVaultStore((s) => s.setRoute);

  const [verifiedForEntry, setVerifiedForEntry] = useState<boolean>(() => {
    if (settings.authGraceSeconds <= 0 || !lastPageAuthAt) return false;
    return Date.now() - lastPageAuthAt < settings.authGraceSeconds * 1000;
  });

  const [wrappedRecord, setWrappedRecord] = useState<WrappedKeyRecord | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [showKeyFallback, setShowKeyFallback] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    getWrappedKeyRecord(user.uid).then((rec) => setWrappedRecord(rec ?? null));
  }, [user]);

  if (verifiedForEntry) {
    return <>{children}</>;
  }

  const handleBiometricVerify = async () => {
    if (!wrappedRecord) return;
    setBusy(true);
    setError(null);
    try {
      const unwrapped = await unlockWithBiometricWrap(wrappedRecord);
      if (unwrapped !== masterKey) {
        throw new Error('Biometric credential does not match the active vault key.');
      }
      markPageAuthenticated();
      setVerifiedForEntry(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Biometric verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!wrappedRecord) return;
    setBusy(true);
    setError(null);
    try {
      const unwrapped = await unlockWithDevicePinWrap(wrappedRecord, pinInput);
      if (unwrapped !== masterKey) {
        throw new Error('Device PIN does not match the active vault key.');
      }
      markPageAuthenticated();
      setVerifiedForEntry(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect Device PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleKeySubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (keyInput.trim() !== masterKey) {
      setError('Master Key does not match the active vault.');
      return;
    }
    markPageAuthenticated();
    setVerifiedForEntry(true);
  };

  return (
    <div className="mx-auto max-w-md space-y-5 rounded-2xl border border-slate-800 bg-slate-900/90 p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Verify to Open {pageTitle}</h2>
          <p className="text-xs text-slate-400">
            Page-entry security check ({settings.authGraceSeconds === 0 ? 'strict mode' : `${settings.authGraceSeconds}s grace window`}).
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!showKeyFallback && wrappedRecord?.mode === 'webauthn-prf' && (
        <button
          type="button"
          disabled={busy}
          onClick={handleBiometricVerify}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
        >
          <Fingerprint className="h-5 w-5" />
          {busy ? 'Verifying...' : 'Verify with Face ID / Fingerprint'}
        </button>
      )}

      {!showKeyFallback && wrappedRecord?.mode === 'device-pin' && (
        <form onSubmit={handlePinSubmit} className="space-y-3">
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
            {busy ? 'Verifying...' : 'Verify PIN'}
          </button>
        </form>
      )}

      {(showKeyFallback || !wrappedRecord) && (
        <form onSubmit={handleKeySubmit} className="space-y-3">
          <label className="block text-xs font-medium text-slate-300">
            Confirm Master Key (<span className="font-mono">kjar_...</span>)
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
            disabled={!keyInput.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            Verify Master Key
          </button>
        </form>
      )}

      <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
        {wrappedRecord && (
          <button
            type="button"
            onClick={() => {
              setShowKeyFallback((v) => !v);
              setError(null);
            }}
            className="text-sky-400 hover:underline"
          >
            {showKeyFallback ? 'Use Biometric / PIN instead' : 'Use Master Key instead'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setRoute('dashboard')}
          className="ml-auto text-slate-400 hover:text-slate-200"
        >
          Back to Dashboard
        </button>
      </div>
    </div>
  );
}
