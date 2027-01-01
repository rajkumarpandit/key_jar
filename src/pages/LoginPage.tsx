import type { User } from 'firebase/auth';
import { ArrowLeft, Check, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { BottomBar } from '../components/BottomBar.tsx';
import { GoogleMark, PassPocketEmblem } from '../components/Brand.tsx';
import { TermsModal } from '../components/TermsModal.tsx';
import { goToLanding, navigate } from '../services/navigation.ts';
import { signInWithGoogle, signOutKeyJar } from '../services/authService.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface LoginPageProps {
  mode: 'signin' | 'signup';
  /** A first-time account is signed in with Google but has not accepted the Terms. */
  termsRequired: boolean;
  sessionError: string | null;
  onSignedIn: (user: User) => Promise<void>;
  onAcceptTerms: () => Promise<void>;
}

export function LoginPage({
  mode,
  termsRequired,
  sessionError,
  onSignedIn,
  onAcceptTerms,
}: LoginPageProps) {
  const user = useVaultStore((s) => s.user);
  const userDoc = useVaultStore((s) => s.userDoc);
  const setSession = useVaultStore((s) => s.setSession);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const isSignUp = mode === 'signup';
  const isSuspended = userDoc?.status === 'suspended';
  const shownError = error ?? sessionError;

  const handleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const signedInUser = await signInWithGoogle({ acceptedTerms: isSignUp && agreed });
      await onSignedIn(signedInUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptGate = async () => {
    setBusy(true);
    setError(null);
    try {
      await onAcceptTerms();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account.');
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
      <div className="flex min-h-dvh flex-col bg-slate-950">
        <main className="screen-pad flex flex-1 items-center justify-center">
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
        <BottomBar />
      </div>
    );
  }

  const googleDisabled = busy || (isSignUp && !agreed);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-slate-950">
      {/* Subtle ambient background glow */}
      <div
        className="pointer-events-none absolute -top-36 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-sky-500/15 blur-3xl"
        aria-hidden="true"
      />

      <header className="relative pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-5xl items-center px-3 py-2">
          <button
            type="button"
            onClick={goToLanding}
            className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-slate-400 hover:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Home
          </button>
        </div>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-4 py-6">
        <div className="w-full max-w-md space-y-6 rounded-3xl border border-slate-800/90 bg-slate-900/75 p-6 shadow-[0_24px_80px_-15px_rgba(2,6,23,0.9)] backdrop-blur-xl sm:p-8">
          <div className="flex flex-col items-center space-y-3 text-center">
            <PassPocketEmblem />
            <div className="space-y-1">
              <h1 className="bg-gradient-to-r from-white via-slate-100 to-sky-300 bg-clip-text text-3xl font-bold tracking-tight text-transparent">
                PassPocket
              </h1>
              <p className="text-sm font-medium tracking-wide text-slate-400">
                {isSignUp ? 'Create your account' : 'Sign in to your vault'}
              </p>
            </div>
          </div>

          {shownError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-left text-xs text-rose-200"
            >
              {shownError}
            </div>
          )}

          <div className="space-y-3">
            {isSignUp && (
              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
                {agreed && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
                <span>
                  {agreed ? 'You accepted the' : 'Please read and accept the'}{' '}
                  <a
                    href="#terms"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowTerms(true);
                    }}
                    className="py-2 font-medium text-sky-400 underline underline-offset-4"
                  >
                    Terms &amp; Conditions
                  </a>
                </span>
              </p>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={googleDisabled}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-slate-900 shadow-lg shadow-slate-950/40 transition hover:bg-slate-100 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <GoogleMark />
              <span>{busy ? 'Signing in…' : 'Continue with Google'}</span>
            </button>
          </div>

          <p className="text-center text-sm text-slate-400">
            {isSignUp ? 'Already have an account?' : 'New to PassPocket?'}{' '}
            <button
              type="button"
              onClick={() => {
                setError(null);
                navigate(isSignUp ? '/signin' : '/signup');
              }}
              className="px-1 py-2 font-medium text-sky-400 hover:underline"
            >
              {isSignUp ? 'Sign in' : 'Sign up'}
            </button>
          </p>

          <p className="text-center text-[11px] leading-relaxed text-slate-500">
            Uses non-sensitive <span className="font-mono text-slate-400">drive.file</span> scope
            only — PassPocket can only access the vault file it creates.
          </p>
        </div>
      </main>

      <BottomBar />

      {showTerms && !termsRequired && (
        <TermsModal
          onClose={() => setShowTerms(false)}
          onAgree={() => {
            setAgreed(true);
            setShowTerms(false);
          }}
        />
      )}
      {termsRequired && (
        <TermsModal
          busy={busy}
          error={shownError}
          closeLabel="Decline & Sign Out"
          onClose={handleSignOut}
          onAgree={handleAcceptGate}
        />
      )}
    </div>
  );
}
