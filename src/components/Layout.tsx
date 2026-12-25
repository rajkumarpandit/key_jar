import { ArrowLeft, Cloud, CloudOff, Lock, LogOut, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { signOutKeyJar } from '../services/authService.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface LayoutProps {
  title?: string;
  onSync?: () => void;
  children: ReactNode;
}

export function Layout({ title, onSync, children }: LayoutProps) {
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            {route !== 'dashboard' && (
              <button
                type="button"
                onClick={() => setRoute('dashboard')}
                aria-label="Back to Dashboard"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <span className="text-lg font-bold tracking-tight text-sky-400">
              {title || 'PassPocket'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${badgeConfig.cls}`}
            >
              <StatusIcon className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              {badgeConfig.label}
            </span>

            {onSync && (
              <button
                type="button"
                onClick={onSync}
                disabled={syncStatus === 'syncing'}
                title="Sync with Google Drive"
                className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={lockVault}
              title="Lock Vault"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200"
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

      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
    </div>
  );
}
