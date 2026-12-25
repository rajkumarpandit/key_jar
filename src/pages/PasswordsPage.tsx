import { ExternalLink, Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { AuthGate } from '../components/AuthGate.tsx';
import { Layout } from '../components/Layout.tsx';
import { MaskedField } from '../components/MaskedField.tsx';
import { useVaultStore } from '../store/useVaultStore.ts';
import type { PasswordEntry } from '../types/vault.ts';

interface PasswordsPageProps {
  onManualSync: () => Promise<void>;
}

function getExpiryBadge(expiryDate?: string): { label: string; cls: string } | null {
  if (!expiryDate) return null;
  const diffDays = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / 86_400_000);
  if (Number.isNaN(diffDays)) return null;
  if (diffDays < 0) {
    return { label: 'Expired', cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300' };
  }
  if (diffDays <= 30) {
    return {
      label: `Expires in ${diffDays}d`,
      cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    };
  }
  return null;
}

export function PasswordsPage({ onManualSync }: PasswordsPageProps) {
  const vault = useVaultStore((s) => s.vault);
  const upsertPassword = useVaultStore((s) => s.upsertPassword);
  const deletePassword = useVaultStore((s) => s.deletePassword);

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<PasswordEntry | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [serviceApp, setServiceApp] = useState('');
  const [keyUsername, setKeyUsername] = useState('');
  const [password, setPassword] = useState('');
  const [linkedEmail, setLinkedEmail] = useState('');
  const [dateCreated, setDateCreated] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [linkedPhone, setLinkedPhone] = useState('');
  const [linkedUrl, setLinkedUrl] = useState('');
  const [remarks, setRemarks] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const templateNames = useMemo(
    () => new Set((vault?.templates ?? []).map((t) => t.pseudoName)),
    [vault?.templates],
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = vault?.passwords ?? [];
    if (!q) return list;
    return list.filter((p) => p.serviceApp.toLowerCase().includes(q));
  }, [vault?.passwords, query]);

  const openAdd = () => {
    setEditing(null);
    setServiceApp('');
    setKeyUsername('');
    setPassword('');
    setLinkedEmail('');
    setDateCreated(new Date().toISOString().slice(0, 10));
    setExpiryDate('');
    setLinkedPhone('');
    setLinkedUrl('');
    setRemarks('');
    setError(null);
    setShowForm(true);
  };

  const openEdit = (item: PasswordEntry) => {
    setEditing(item);
    setServiceApp(item.serviceApp);
    setKeyUsername(item.keyUsername);
    setPassword(item.password);
    setLinkedEmail(item.linkedEmail ?? '');
    setDateCreated(item.dateCreated ?? '');
    setExpiryDate(item.expiryDate ?? '');
    setLinkedPhone(item.linkedPhone ?? '');
    setLinkedUrl(item.linkedUrl ?? '');
    setRemarks(item.remarks ?? '');
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!serviceApp.trim() || !keyUsername || !password) {
      setError('Service / App, Key / Username, and Password are required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await upsertPassword({
        id: editing?.id,
        serviceApp: serviceApp.trim(),
        keyUsername,
        password,
        linkedEmail,
        dateCreated,
        expiryDate,
        linkedPhone,
        linkedUrl,
        remarks,
      });
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save password entry.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: PasswordEntry) => {
    if (!window.confirm(`Delete password entry for "${item.serviceApp}"?`)) return;
    setError(null);
    try {
      await deletePassword(item.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete password entry.');
    }
  };

  return (
    <Layout title="Password Manager" onSync={onManualSync}>
      <AuthGate pageTitle="Password Manager">
        <div className="space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search service or app…"
                className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2.5 pl-9 pr-3 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {showForm && (
            <form
              onSubmit={handleSave}
              className="space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-100">
                  {editing ? 'Edit Password' : 'New Password'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300">Service / App *</label>
                  <input
                    type="text"
                    value={serviceApp}
                    onChange={(e) => setServiceApp(e.target.value)}
                    placeholder="e.g. GitHub, HDFC NetBanking"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">Key / Username *</label>
                  <input
                    type="text"
                    value={keyUsername}
                    onChange={(e) => setKeyUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">
                    Password or Pseudo Name *
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">Linked Email</label>
                  <input
                    type="email"
                    value={linkedEmail}
                    onChange={(e) => setLinkedEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">Linked Phone</label>
                  <input
                    type="tel"
                    value={linkedPhone}
                    onChange={(e) => setLinkedPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">Date Created</label>
                  <input
                    type="date"
                    value={dateCreated}
                    onChange={(e) => setDateCreated(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">Expiry Date</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300">Linked URL</label>
                  <input
                    type="url"
                    value={linkedUrl}
                    onChange={(e) => setLinkedUrl(e.target.value)}
                    placeholder="https://"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300">Remarks</label>
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {busy ? 'Saving…' : 'Save Password'}
                </button>
              </div>
            </form>
          )}

          {items.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              No password entries yet. Tap <strong>Add</strong> to store your first credential.
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const isTemplateMatch = templateNames.has(item.password);
                const expiryBadge = getExpiryBadge(item.expiryDate);

                return (
                  <div
                    key={item.id}
                    className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-100">
                            {item.serviceApp}
                          </h3>
                          {isTemplateMatch && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/40 bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-300">
                              <Tag className="h-3 w-3" />
                              Template match
                            </span>
                          )}
                          {expiryBadge && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${expiryBadge.cls}`}
                            >
                              {expiryBadge.label}
                            </span>
                          )}
                        </div>
                        {item.linkedUrl && (
                          <a
                            href={item.linkedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline"
                          >
                            {item.linkedUrl}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          aria-label={`Edit ${item.serviceApp}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          aria-label={`Delete ${item.serviceApp}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <MaskedField label="Key / Username" value={item.keyUsername} />
                      <MaskedField label="Password" value={item.password} />
                    </div>

                    {(item.linkedEmail || item.linkedPhone || item.dateCreated || item.expiryDate || item.remarks) && (
                      <div className="space-y-1 rounded-xl border border-slate-800/80 bg-slate-950/40 p-3 text-xs text-slate-400">
                        {item.linkedEmail && <div>Email: {item.linkedEmail}</div>}
                        {item.linkedPhone && <div>Phone: {item.linkedPhone}</div>}
                        {(item.dateCreated || item.expiryDate) && (
                          <div>
                            {item.dateCreated ? `Created: ${item.dateCreated}` : ''}
                            {item.dateCreated && item.expiryDate ? ' · ' : ''}
                            {item.expiryDate ? `Expires: ${item.expiryDate}` : ''}
                          </div>
                        )}
                        {item.remarks && <div className="text-slate-300">Notes: {item.remarks}</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </AuthGate>
    </Layout>
  );
}
