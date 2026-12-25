import { RefreshCw, Shield, UserCheck, UserX } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Layout } from '../components/Layout.tsx';
import { listAllUsers, setUserStatus } from '../services/adminService.ts';
import { useVaultStore } from '../store/useVaultStore.ts';
import type { KeyJarUserDoc } from '../types/user.ts';

interface AdminPageProps {
  onManualSync: () => Promise<void>;
}

export function AdminPage({ onManualSync }: AdminPageProps) {
  const currentUser = useVaultStore((s) => s.user);
  const currentUserDoc = useVaultStore((s) => s.userDoc);

  const [users, setUsers] = useState<KeyJarUserDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAllUsers();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load KeyJar users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentUserDoc?.role === 'admin') {
      loadUsers();
    }
  }, [currentUserDoc?.role, loadUsers]);

  if (currentUserDoc?.role !== 'admin') {
    return (
      <Layout title="Admin Panel" onSync={onManualSync}>
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-center text-sm text-rose-200">
          Access denied. Administrator role required.
        </div>
      </Layout>
    );
  }

  const handleToggleStatus = async (target: KeyJarUserDoc) => {
    if (target.uid === currentUser?.uid) return;
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    setUpdatingUid(target.uid);
    setError(null);
    try {
      await setUserStatus(target.uid, nextStatus);
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, status: nextStatus } : u)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    } finally {
      setUpdatingUid(null);
    }
  };

  return (
    <Layout title="Admin Panel" onSync={onManualSync}>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold text-amber-200">PassPocket User Management</h2>
              <p className="text-xs text-slate-400">
                App access control only — admins never have access to any user&apos;s Drive vault.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
            Loading users…
          </div>
        ) : (
          <div className="space-y-2.5">
            {users.map((u) => {
              const isSelf = u.uid === currentUser?.uid;
              const isActive = u.status === 'active';
              return (
                <div
                  key={u.uid}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-100">
                        {u.displayName || u.email}
                      </span>
                      <span className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] uppercase text-slate-400">
                        {u.role}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          isActive
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {u.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">{u.email}</div>
                    <div className="text-[11px] text-slate-500">
                      v{u.appVersion} · Vault {u.vaultInitialized ? 'initialized' : 'not initialized'}
                    </div>
                  </div>

                  {!isSelf && (
                    <button
                      type="button"
                      disabled={updatingUid === u.uid}
                      onClick={() => handleToggleStatus(u)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                        isActive
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                          : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <UserX className="h-3.5 w-3.5" />
                          Suspend
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          Reactivate
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
