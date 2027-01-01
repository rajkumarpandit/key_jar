import {
  CreditCard,
  FileKey2,
  KeyRound,
  Lock,
  RefreshCw,
  Settings,
  Shield,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { DeleteAccountDialog } from '../components/DeleteAccountDialog.tsx';
import { Layout } from '../components/Layout.tsx';
import { useVaultStore } from '../store/useVaultStore.ts';

interface DashboardPageProps {
  onManualSync: () => Promise<void>;
}

export function DashboardPage({ onManualSync }: DashboardPageProps) {
  const userDoc = useVaultStore((s) => s.userDoc);
  const vault = useVaultStore((s) => s.vault);
  const lastSyncedAt = useVaultStore((s) => s.lastSyncedAt);
  const syncStatus = useVaultStore((s) => s.syncStatus);
  const setRoute = useVaultStore((s) => s.setRoute);
  const lockVault = useVaultStore((s) => s.lockVault);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);

  const cards = [
    {
      route: 'passwords' as const,
      title: 'Password Manager',
      subtitle: 'Encrypted service logins & linked metadata',
      count: vault?.passwords.length ?? 0,
      icon: KeyRound,
      accent: 'text-sky-400 bg-sky-500/15',
    },
    {
      route: 'ids' as const,
      title: 'ID Manager',
      subtitle: 'PAN, Aadhaar, Passport, Bank & IDs',
      count: vault?.ids.length ?? 0,
      icon: CreditCard,
      accent: 'text-emerald-400 bg-emerald-500/15',
    },
    {
      route: 'templates' as const,
      title: 'Password Templates',
      subtitle: 'Reusable pseudo-names & rotation hints',
      count: vault?.templates.length ?? 0,
      icon: FileKey2,
      accent: 'text-violet-400 bg-violet-500/15',
    },
  ];

  return (
    <Layout title="PassPocket" onSync={onManualSync}>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-100">
                {userDoc?.displayName || 'Vault Unlocked'}
              </p>
              <p className="text-xs text-slate-400">
                {lastSyncedAt
                  ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}`
                  : 'Vault ready'}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onManualSync}
                disabled={syncStatus === 'syncing'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                Sync
              </button>
              <button
                type="button"
                onClick={lockVault}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <Lock className="h-3.5 w-3.5" />
                Lock
              </button>
            </div>
          </div>
        </section>

        <section className="grid gap-3">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.route}
                type="button"
                onClick={() => setRoute(card.route)}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 text-left transition hover:border-sky-500/40 hover:bg-slate-900"
              >
                <div className="flex items-center gap-3.5">
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${card.accent}`}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-100">{card.title}</h2>
                    <p className="text-xs text-slate-400">{card.subtitle}</p>
                  </div>
                </div>
                <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-300">
                  {card.count}
                </span>
              </button>
            );
          })}
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setRoute('settings')}
            className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-slate-700 hover:bg-slate-900"
          >
            <Settings className="h-5 w-5 text-slate-400" />
            <div>
              <div className="text-sm font-semibold text-slate-200">Settings & Security</div>
              <div className="text-xs text-slate-400">Biometrics, grace timer, recovery key</div>
            </div>
          </button>

          {userDoc?.role === 'admin' && (
            <button
              type="button"
              onClick={() => setRoute('admin')}
              className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-left transition hover:border-amber-500/50 hover:bg-amber-500/10"
            >
              <Shield className="h-5 w-5 text-amber-400" />
              <div>
                <div className="text-sm font-semibold text-amber-200">Admin Panel</div>
                <div className="text-xs text-amber-300/70">Manage PassPocket user access</div>
              </div>
            </button>
          )}
        </section>

        <button
          type="button"
          onClick={() => setShowDeleteAccount(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/20 px-4 py-3 text-sm font-medium text-rose-300 transition hover:border-rose-500/40 hover:bg-rose-500/10"
        >
          <UserX className="h-4 w-4" />
          Delete Account
        </button>
      </div>

      {showDeleteAccount && (
        <DeleteAccountDialog
          isAdmin={userDoc?.role === 'admin'}
          onClose={() => setShowDeleteAccount(false)}
        />
      )}
    </Layout>
  );
}
