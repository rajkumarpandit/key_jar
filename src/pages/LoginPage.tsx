import { HardDrive, KeyRound, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { signInWithGoogle, signOutKeyJar } from '../services/authService.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface LoginPageProps {
  onSignedIn: () => Promise<void>;
}

function PassPocketEmblem() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      className="h-14 w-14 drop-shadow-[0_8px_24px_rgba(56,189,248,0.22)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="login-pp-bg" x1="16" y1="12" x2="112" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
        <linearGradient id="login-pp-stroke" x1="28" y1="24" x2="100" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#818cf8" />
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="30" fill="url(#login-pp-bg)" />
      <rect x="2" y="2" width="124" height="124" rx="28" stroke="#1e293b" strokeWidth="2.5" />
      <path
        d="M28 38c0-6.627 5.373-12 12-12h48c6.627 0 12 5.373 12 12v34c0 19.882-16.118 34-36 34S28 91.882 28 72V38z"
        fill="#0f172a"
        stroke="url(#login-pp-stroke)"
        strokeWidth="5"
      />
      <path
        d="M28 42l36 22 36-22"
        stroke="url(#login-pp-stroke)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="64" cy="64" r="9" fill="#38bdf8" />
      <path d="M64 72v15" stroke="#38bdf8" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M64 81h6" stroke="#818cf8" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.12 7.12 0 0 1 4.88 12c0-.79.14-1.56.39-2.29V6.62H1.29A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginPage({ onSignedIn }: LoginPageProps) {
  const user = useVaultStore((s) => s.user);
  const userDoc = useVaultStore((s) => s.userDoc);
  const setSession = useVaultStore((s) => s.setSession);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSuspended = userDoc?.status === 'suspended';

  const handleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await signInWithGoogle();
      setSession(result.user, result.userDoc);
      if (!result.suspended) {
        await onSignedIn();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutKeyJar();
    setSession(null, null);
  };

  if (user && isSuspended) {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-rose-500/40 bg-slate-900/90 p-7 text-center shadow-2xl backdrop-blur-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-rose-200">Account Suspended</h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Your access to PassPocket has been suspended by the administrator. Your encrypted
              vault file remains safe in your Google Drive.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
          >
            Sign Out ({user.email})
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10">
      {/* Subtle ambient background glow */}
      <div
        className="pointer-events-none absolute -top-36 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-sky-500/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-40 right-1/4 h-80 w-80 rounded-full bg-indigo-500/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md space-y-6 rounded-3xl border border-slate-800/90 bg-slate-900/75 p-7 shadow-[0_24px_80px_-15px_rgba(2,6,23,0.9)] backdrop-blur-xl sm:p-8">
        <div className="flex flex-col items-center space-y-3 text-center">
          <PassPocketEmblem />
          <div className="space-y-1">
            <h1 className="bg-gradient-to-r from-white via-slate-100 to-sky-300 bg-clip-text text-3xl font-bold tracking-tight text-transparent">
              PassPocket
            </h1>
            <p className="text-sm font-medium tracking-wide text-slate-400">
              Personal password storage
            </p>
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-4 text-xs text-slate-300">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-4 w-4 shrink-0 text-sky-400" />
            <span>Zero-knowledge AES-256-GCM encryption in your browser</span>
          </div>
          <div className="flex items-center gap-3">
            <HardDrive className="h-4 w-4 shrink-0 text-indigo-400" />
            <span>Encrypted vault stored privately in your Google Drive</span>
          </div>
          <div className="flex items-center gap-3">
            <KeyRound className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>3-second auto-masking &amp; biometric quick unlock</span>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-left text-xs text-rose-200">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={busy}
          className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-slate-900 shadow-lg shadow-slate-950/40 transition hover:bg-slate-100 active:scale-[0.99] disabled:opacity-50"
        >
          <GoogleMark />
          <span>{busy ? 'Signing in…' : 'Continue with Google'}</span>
        </button>

        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          Uses non-sensitive <span className="font-mono text-slate-400">drive.file</span> scope
          only — PassPocket can only access the vault file it creates.
        </p>
      </div>
    </main>
  );
}
