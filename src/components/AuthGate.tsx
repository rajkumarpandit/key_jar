import { ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  unlockWithBiometricWrap,
  unlockWithDevicePinWrap,
} from '../crypto/webauthn.ts';
import type { WrappedKeyRecord } from '../services/localDb.ts';
import { useVaultStore } from '../store/useVaultStore.ts';
import { UnlockMethods } from './UnlockMethods.tsx';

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

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (verifiedForEntry) {
    return <>{children}</>;
  }

  const handleBiometricVerify = async (record: WrappedKeyRecord) => {
    setBusy(true);
    setError(null);
    try {
      const unwrapped = await unlockWithBiometricWrap(record);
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

  const handlePinSubmit = async (record: WrappedKeyRecord, pin: string) => {
    setBusy(true);
    setError(null);
    try {
      const unwrapped = await unlockWithDevicePinWrap(record, pin);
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

  const handleKeySubmit = (key: string) => {
    setError(null);
    if (key.trim() !== masterKey) {
      setError('Master Key does not match the active vault.');
      return;
    }
    markPageAuthenticated();
    setVerifiedForEntry(true);
  };

  return (
    <div className="mx-auto max-w-md space-y-5 rounded-2xl border border-slate-800 bg-slate-900/90 p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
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

      <UnlockMethods
        uid={user?.uid}
        busy={busy}
        action="Verify"
        onBiometric={handleBiometricVerify}
        onPin={handlePinSubmit}
        onMasterKey={handleKeySubmit}
        onMethodChange={() => setError(null)}
      />

      <div className="flex justify-end pt-1 text-xs">
        <button
          type="button"
          onClick={() => setRoute('dashboard')}
          className="text-slate-400 hover:text-slate-200"
        >
          Back to Dashboard
        </button>
      </div>
    </div>
  );
}
