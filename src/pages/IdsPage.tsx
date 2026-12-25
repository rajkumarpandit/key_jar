import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { AuthGate } from '../components/AuthGate.tsx';
import { Layout } from '../components/Layout.tsx';
import { MaskedField } from '../components/MaskedField.tsx';
import { useVaultStore } from '../store/useVaultStore.ts';
import type { IdEntry } from '../types/vault.ts';

interface IdsPageProps {
  onManualSync: () => Promise<void>;
}

function getExpiryBadge(expiryDate?: string): { label: string; cls: string } | null {
  if (!expiryDate) return null;
  const diffDays = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / 86_400_000);
  if (Number.isNaN(diffDays)) return null;
  if (diffDays < 0) {
    return { label: 'Expired', cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300' };
  }
  if (diffDays <= 60) {
    return {
      label: `Expires in ${diffDays}d`,
      cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    };
  }
  return null;
}

export function IdsPage({ onManualSync }: IdsPageProps) {
  const vault = useVaultStore((s) => s.vault);
  const upsertIdEntry = useVaultStore((s) => s.upsertIdEntry);
  const deleteIdEntry = useVaultStore((s) => s.deleteIdEntry);

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<IdEntry | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [serviceName, setServiceName] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = vault?.ids ?? [];
    if (!q) return list;
    return list.filter((i) => i.serviceName.toLowerCase().includes(q));
  }, [vault?.ids, query]);

  const openAdd = () => {
    setEditing(null);
    setServiceName('');
    setIdNumber('');
    setIssueDate('');
    setExpiryDate('');
    setError(null);
    setShowForm(true);
  };

  const openEdit = (item: IdEntry) => {
    setEditing(item);
    setServiceName(item.serviceName);
    setIdNumber(item.idNumber);
    setIssueDate(item.issueDate ?? '');
    setExpiryDate(item.expiryDate ?? '');
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim() || !idNumber) {
      setError('Service Name and ID Number are required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await upsertIdEntry({
        id: editing?.id,
        serviceName: serviceName.trim(),
        idNumber,
        issueDate,
        expiryDate,
      });
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save ID entry.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: IdEntry) => {
    if (!window.confirm(`Delete ID entry "${item.serviceName}"?`)) return;
    setError(null);
    try {
      await deleteIdEntry(item.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete ID entry.');
    }
  };

  return (
    <Layout title="ID Manager" onSync={onManualSync}>
      <AuthGate pageTitle="ID Manager">
        <div className="space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search IDs (PAN, Aadhaar, Passport…)"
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
                  {editing ? 'Edit ID' : 'New ID'}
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
                  <label className="block text-xs font-medium text-slate-300">Service Name *</label>
                  <input
                    type="text"
                    value={serviceName}
                    onChange={(e) => setServiceName(e.target.value)}
                    placeholder="e.g. PAN, Aadhaar, Passport, HDFC Account"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300">ID Number *</label>
                  <input
                    type="password"
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">Issue Date</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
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
                  {busy ? 'Saving…' : 'Save ID'}
                </button>
              </div>
            </form>
          )}

          {items.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              No ID entries yet. Tap <strong>Add</strong> to store an ID number.
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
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
                            {item.serviceName}
                          </h3>
                          {expiryBadge && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${expiryBadge.cls}`}
                            >
                              {expiryBadge.label}
                            </span>
                          )}
                        </div>
                        {(item.issueDate || item.expiryDate) && (
                          <p className="text-xs text-slate-400">
                            {item.issueDate ? `Issued: ${item.issueDate}` : ''}
                            {item.issueDate && item.expiryDate ? ' · ' : ''}
                            {item.expiryDate ? `Expires: ${item.expiryDate}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          aria-label={`Edit ${item.serviceName}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          aria-label={`Delete ${item.serviceName}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <MaskedField label="ID Number" value={item.idNumber} />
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
