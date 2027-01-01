import { ArrowLeft, Cloud, CloudOff, Lock, LogOut, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { signOutKeyJar } from '../services/authService.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface LayoutProps {
  title?: string;
  onSync?: () => void;
  /** Replaces the default "back to dashboard" behaviour of the header arrow. */
  onBack?: () => void;
  /** Slim note pinned to the bottom of the screen. */
  footer?: ReactNode;
  children: ReactNode;
}

export function Layout({ title, onSync, onBack, footer, children }: LayoutProps) {
  const route = useVaultStore((s) => s.route);
  const setRoute = useVaultStore((s) => s.setRoute);
  const syncStatus = useVaultStore((s) => s.syncStatus);
  const syncError = useVaultStore((s) => s.syncError);
  const lockVault = useVaultStore((s) => s.lockVault);
  const setSession = useVaultStore((s) => s.setSession);

  const handleSignOut = async () => {
    lockVault();
    await signOutKeyJar();
    setSession(null, null);
  };

  const badgeConfig = {
    synced: { label: 'Synced', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', icon: Cloud },
    syncing: { label: 'Syncing…', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30', icon: RefreshCw },
    offline: { label: 'Offline Cache', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30', icon: CloudOff },
    error: { label: 'Sync Error', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30', icon: CloudOff },
    idle: { label: 'Ready', cls: 'bg-slate-800 text-slate-300 border-slate-700', icon: Cloud },
  }[syncStatus];

  const StatusIcon = badgeConfig.icon;
  // Phones only have room for the badge when the status needs attention.
  const badgeVisibility =
    syncStatus === 'synced' || syncStatus === 'idle' ? 'hidden sm:inline-flex' : 'inline-flex';

  return (
    <div className="flex min-h-dvh flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {route !== 'dashboard' && (
              <button
                type="button"
                onClick={onBack ?? (() => setRoute('dashboard'))}
                aria-label="Back"
                className="flex shrink-0 items-center justify-center rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <span className="truncate text-base font-bold tracking-tight text-sky-400 sm:text-lg">
              {title || 'PassPocket'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* On phones, Sign Out lives in Settings to keep the header uncluttered. */}
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200 sm:inline-flex"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>

            <span
              title={badgeConfig.label}
              className={`${badgeVisibility} items-center gap-1.5 rounded-full border p-1.5 text-[11px] font-medium sm:px-2.5 sm:py-1 ${badgeConfig.cls}`}
            >
              <StatusIcon className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span className="sr-only sm:not-sr-only">{badgeConfig.label}</span>
            </span>

            {onSync && (
              <button
                type="button"
                onClick={onSync}
                disabled={syncStatus === 'syncing'}
                title="Sync with Google Drive"
                aria-label="Sync with Google Drive"
                className="flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={lockVault}
              title="Lock Vault"
              aria-label="Lock Vault"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200"
            >
              <Lock className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>
        {syncError && (
          <div className="border-t border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-center text-xs text-rose-200">
            {syncError}
          </div>
        )}
      </header>

      <main
        className={`mx-auto w-full max-w-3xl flex-1 px-4 pt-6 ${
          footer ? 'pb-6' : 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]'
        }`}
      >
        {children}
      </main>

      {footer && (
        <div className="sticky bottom-0 z-20 border-t border-slate-800/80 bg-slate-950/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto max-w-3xl">{footer}</div>
        </div>
      )}
    </div>
  );
}
