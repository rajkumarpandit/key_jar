import { CheckCircle2, Eye, Fingerprint, HardDrive, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { BottomBar } from '../components/BottomBar.tsx';
import { PassPocketEmblem } from '../components/Brand.tsx';
import { TermsModal } from '../components/TermsModal.tsx';
import { FREE_PERIOD_MONTHS } from '../content/terms.ts';
import { navigate } from '../services/navigation.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Zero-knowledge encryption',
    text: 'AES-256-GCM on your device. We never see your passwords or your key.',
  },
  {
    icon: HardDrive,
    title: 'Private in your Google Drive',
    text: 'One encrypted file that you own. No PassPocket server holds a copy.',
  },
  {
    icon: Fingerprint,
    title: 'Biometric quick unlock',
    text: 'Fingerprint or face, a device PIN, or your Master Key.',
  },
  {
    icon: Eye,
    title: '3-second auto-masking',
    text: 'Sensitive values reveal briefly, then hide again.',
  },
];

const STEPS = [
  'Sign up with your Google account.',
  'Save your Master Key somewhere safe and offline.',
  'Add passwords and IDs, then unlock in a tap.',
];

export function LandingPage() {
  const [showTerms, setShowTerms] = useState(false);
  const accountDeleted = useVaultStore((s) => s.accountDeleted);
  const setAccountDeleted = useVaultStore((s) => s.setAccountDeleted);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-slate-950 text-slate-100">
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-sky-500/10 blur-3xl"
        aria-hidden="true"
      />

      <header className="relative pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2.5">
            <PassPocketEmblem className="h-9 w-9" />
            <span className="text-base font-semibold tracking-tight">PassPocket</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/signin')}
            className="rounded-full px-4 py-2 text-sm font-medium text-slate-300 transition hover:text-white"
          >
            Sign in
          </button>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-5xl px-5">
        {accountDeleted && (
          <div
            role="status"
            className="mt-2 flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm leading-relaxed text-emerald-100"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <p className="flex-1">
              Your data has been removed from our database. However, your encrypted password file
              remains in your Google Drive.
            </p>
            <button
              type="button"
              onClick={() => setAccountDeleted(false)}
              aria-label="Dismiss"
              className="flex shrink-0 items-center justify-center rounded-lg p-1 text-emerald-300 hover:bg-emerald-500/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <section className="grid items-center gap-12 py-10 md:grid-cols-2 md:py-20">
          <div className="space-y-6 text-center md:text-left">
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-sky-400">
              Personal password storage
            </p>
            <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-balance sm:text-5xl">
              Your passwords.
              <br />
              Your Drive.
              <br />
              <span className="text-slate-400">Only your key.</span>
            </h1>
            <p className="mx-auto max-w-md text-base leading-relaxed text-slate-400 md:mx-0">
              A private vault for your passwords and IDs, encrypted on your device and stored in
              your own Google Drive.
            </p>

            <div className="mx-auto flex max-w-sm flex-col gap-3 sm:flex-row md:mx-0">
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="flex-1 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-slate-200"
              >
                Sign up
              </button>
              <button
                type="button"
                onClick={() => navigate('/signin')}
                className="flex-1 rounded-full border border-slate-700 px-6 py-3.5 text-sm font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-900"
              >
                Sign in
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Free for your first {FREE_PERIOD_MONTHS} months.
            </p>
          </div>

          <div className="mx-auto w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/60 p-5 shadow-[0_32px_80px_-24px_rgba(2,6,23,1)] sm:p-6">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
              <h2 className="font-medium uppercase tracking-widest">Your vault</h2>
              <span className="flex items-center gap-1.5 text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Encrypted
              </span>
            </div>
            <ul className="divide-y divide-slate-800/80">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex items-start gap-4 py-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-400">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
                    <p className="text-sm leading-relaxed text-slate-400">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-t border-slate-800/80 py-14">
          <h2 className="text-center text-xs font-medium uppercase tracking-[0.22em] text-slate-500">
            How it works
          </h2>
          <ol className="mx-auto mt-6 grid max-w-md gap-4 md:max-w-none md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step} className="flex items-start gap-3 md:flex-col md:items-center md:text-center">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-700 text-xs font-semibold text-slate-300">
                  {index + 1}
                </span>
                <p className="pt-1 text-sm leading-relaxed text-slate-300 md:pt-0">{step}</p>
              </li>
            ))}
          </ol>
          <p className="mx-auto mt-8 flex max-w-md items-start gap-2.5 text-xs leading-relaxed text-slate-500">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Good to know: if you lose your Master Key, nobody can recover your vault — not even
              us.
            </span>
          </p>
        </section>
      </main>

      <BottomBar>
        <button
          type="button"
          onClick={() => setShowTerms(true)}
          className="underline-offset-4 hover:text-slate-300 hover:underline"
        >
          Terms &amp; Conditions
        </button>
      </BottomBar>

      {showTerms && <TermsModal onClose={() => setShowTerms(false)} />}
    </div>
  );
}
