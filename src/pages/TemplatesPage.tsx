import { Info, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { AuthGate } from '../components/AuthGate.tsx';
import { DriveStorageNote } from '../components/DriveStorageNote.tsx';
import { Layout } from '../components/Layout.tsx';
import { MaskedField } from '../components/MaskedField.tsx';
import { RecordsTable, ViewToggle, type Column, type ListView } from '../components/RecordsTable.tsx';
import { useBackLayer } from '../services/navigation.ts';
import { useVaultStore } from '../store/useVaultStore.ts';
import type { TemplateEntry } from '../types/vault.ts';

interface TemplatesPageProps {
  onManualSync: () => Promise<void>;
}

export function TemplatesPage({ onManualSync }: TemplatesPageProps) {
  const vault = useVaultStore((s) => s.vault);
  const upsertTemplate = useVaultStore((s) => s.upsertTemplate);
  const deleteTemplate = useVaultStore((s) => s.deleteTemplate);

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<TemplateEntry | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [pseudoName, setPseudoName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ListView>('cards');

  const closeForm = () => {
    setShowForm(false);
    setError(null);
  };

  useBackLayer(showForm, closeForm);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = vault?.templates ?? [];
    if (!q) return list;
    return list.filter((t) => t.pseudoName.toLowerCase().includes(q));
  }, [vault?.templates, query]);

  const openAdd = () => {
    setEditing(null);
    setPseudoName('');
    setPassword('');
    setError(null);
    setShowForm(true);
    window.scrollTo(0, 0);
  };

  const openEdit = (item: TemplateEntry) => {
    setEditing(item);
    setPseudoName(item.pseudoName);
    setPassword(item.password);
    setError(null);
    setShowForm(true);
    window.scrollTo(0, 0);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!pseudoName.trim()) {
      setError('Pseudo Name is required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await upsertTemplate({
        id: editing?.id,
        pseudoName: pseudoName.trim(),
        password,
      });
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: TemplateEntry) => {
    if (!window.confirm(`Delete template "${item.pseudoName}"?`)) return;
    setError(null);
    try {
      await deleteTemplate(item.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete template.');
    }
  };

  const errorBox = error && (
    <div
      role="alert"
      className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
    >
      {error}
    </div>
  );

  const columns: Column<TemplateEntry>[] = [
    {
      header: 'Pseudo Name',
      render: (item) => <span className="font-mono text-xs">{item.pseudoName}</span>,
    },
    {
      header: 'Password / Hint',
      render: (item) => <MaskedField compact label="Password / Hint Value" value={item.password} />,
    },
    {
      header: 'Updated',
      render: (item) => (
        <span className="whitespace-nowrap text-xs">
          {new Date(item.updatedAt).toLocaleDateString()}
        </span>
      ),
    },
  ];

  return (
    <Layout
      title="Password Templates"
      onSync={onManualSync}
      onBack={showForm ? closeForm : undefined}
      footer={showForm ? undefined : <DriveStorageNote />}
    >
      <AuthGate pageTitle="Password Templates">
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            <span>
              Tip: Pure pattern hints (like <span className="font-mono">monyy_key</span> with a
              blank password) are stronger than reusing one static literal password across sites.
            </span>
          </div>

          {!showForm && (
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search pseudo names…"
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
          )}

          {!showForm && errorBox}

          {showForm && (
            <form
              onSubmit={handleSave}
              className="space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-100">
                  {editing ? 'Edit Template' : 'New Template'}
                </h2>
                <button
                  type="button"
                  onClick={closeForm}
                  aria-label="Discard and go back"
                  className="flex items-center justify-center rounded-lg p-1 text-slate-400 hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-300">Pseudo Name *</label>
                <input
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={pseudoName}
                  onChange={(e) => setPseudoName(e.target.value)}
                  placeholder="e.g. monyy_key"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-300">
                  Password / Hint Value (optional)
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank for pure pattern hints"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <DriveStorageNote boxed />

              {errorBox}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeForm}
                  className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {busy ? 'Saving…' : 'Save Template'}
                </button>
              </div>
            </form>
          )}

          {!showForm && items.length > 0 && <ViewToggle view={view} onChange={setView} />}

          {showForm ? null : items.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              No templates yet. Tap <strong>Add</strong> to create your first password template.
            </div>
          ) : view === 'table' ? (
            <RecordsTable
              items={items}
              columns={columns}
              nameOf={(item) => item.pseudoName}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-mono text-sm font-semibold text-slate-100">
                        {item.pseudoName}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Updated {new Date(item.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        aria-label={`Edit ${item.pseudoName}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        aria-label={`Delete ${item.pseudoName}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <MaskedField
                    label="Password / Hint Value"
                    value={item.password}
                    emptyPlaceholder="(pure pattern hint — no stored value)"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </AuthGate>
    </Layout>
  );
}
