import { Clock, ExternalLink, Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AuthGate } from '../components/AuthGate.tsx';
import { DriveStorageNote } from '../components/DriveStorageNote.tsx';
import { Layout } from '../components/Layout.tsx';
import { MaskedField, MaskedInput } from '../components/MaskedField.tsx';
import { RecordsTable, ViewToggle, type Column, type ListView } from '../components/RecordsTable.tsx';
import { decryptDraftPayload, encryptDraftPayload } from '../crypto/vaultCrypto.ts';
import {
  clearPasswordDraftRecord,
  getPasswordDraftRecord,
  savePasswordDraftRecord,
} from '../services/localDb.ts';
import { useBackLayer } from '../services/navigation.ts';
import { useVaultStore } from '../store/useVaultStore.ts';
import type { PasswordCategory, PasswordEntry } from '../types/vault.ts';
import {
  getPasswordCategoryConfig,
  PASSWORD_CATEGORIES,
} from './passwordSchemas.ts';

interface PasswordsPageProps {
  onManualSync: () => Promise<void>;
}

interface PasswordFormDraft {
  editingId?: string;
  category: PasswordCategory;
  serviceApp: string;
  keyUsername: string;
  password: string;
  linkedEmail: string;
  dateCreated: string;
  expiryDate: string;
  linkedPhone: string;
  linkedUrl: string;
  remarks: string;
  details: Record<string, string>;
}

const AUTOSAVE_PREF_KEY = 'passpocket_autosave_password_draft';

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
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
  const user = useVaultStore((s) => s.user);
  const masterKey = useVaultStore((s) => s.masterKey);
  const vault = useVaultStore((s) => s.vault);
  const vaultLockAt = useVaultStore((s) => s.vaultLockAt);
  const upsertPassword = useVaultStore((s) => s.upsertPassword);
  const deletePassword = useVaultStore((s) => s.deletePassword);

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<PasswordEntry | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [category, setCategory] = useState<PasswordCategory>('utilities_others');
  const [serviceApp, setServiceApp] = useState('');
  const [keyUsername, setKeyUsername] = useState('');
  const [password, setPassword] = useState('');
  const [linkedEmail, setLinkedEmail] = useState('');
  const [dateCreated, setDateCreated] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [linkedPhone, setLinkedPhone] = useState('');
  const [linkedUrl, setLinkedUrl] = useState('');
  const [remarks, setRemarks] = useState('');
  const [details, setDetails] = useState<Record<string, string>>({});
  const [categoryFilter, setCategoryFilter] = useState<'all' | PasswordCategory>('all');
  const [autoSaveDraft, setAutoSaveDraft] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTOSAVE_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [draftRestored, setDraftRestored] = useState(false);
  const [lockRemainingMs, setLockRemainingMs] = useState<number | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ListView>('cards');
  const activeCategory = useMemo(() => getPasswordCategoryConfig(category), [category]);
  const isLockUrgent = lockRemainingMs !== null && lockRemainingMs <= 10_000;

  const closeForm = () => {
    setShowForm(false);
    setDraftRestored(false);
    setError(null);
    if (user) void clearPasswordDraftRecord(user.uid);
  };

  useBackLayer(showForm, closeForm);

  const templateNames = useMemo(
    () => new Set((vault?.templates ?? []).map((t) => t.pseudoName)),
    [vault?.templates],
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (vault?.passwords ?? []).filter((item) => {
      if (
        categoryFilter !== 'all' &&
        getPasswordCategoryConfig(item.category).id !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      const categoryLabel = getPasswordCategoryConfig(item.category).label;
      const detailValues = Object.values(item.details ?? {}).join(' ');
      return `${item.serviceApp} ${categoryLabel} ${detailValues}`.toLowerCase().includes(q);
    });
  }, [categoryFilter, vault?.passwords, query]);

  const openAdd = () => {
    setEditing(null);
    setCategory('utilities_others');
    setServiceApp('');
    setKeyUsername('');
    setPassword('');
    setLinkedEmail('');
    setDateCreated(new Date().toISOString().slice(0, 10));
    setExpiryDate('');
    setLinkedPhone('');
    setLinkedUrl('');
    setRemarks('');
    setDetails({});
    setDraftRestored(false);
    setError(null);
    setShowForm(true);
    window.scrollTo(0, 0);
  };

  const openEdit = (item: PasswordEntry) => {
    setEditing(item);
    setCategory(item.category ?? 'utilities_others');
    setServiceApp(item.serviceApp);
    setKeyUsername(item.keyUsername);
    setPassword(item.password);
    setLinkedEmail(item.linkedEmail ?? '');
    setDateCreated(item.dateCreated ?? '');
    setExpiryDate(item.expiryDate ?? '');
    setLinkedPhone(item.linkedPhone ?? '');
    setLinkedUrl(item.linkedUrl ?? '');
    setRemarks(item.remarks ?? '');
    setDetails(item.details ? { ...item.details } : {});
    setDraftRestored(false);
    setError(null);
    setShowForm(true);
    window.scrollTo(0, 0);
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
        category,
        serviceApp: serviceApp.trim(),
        keyUsername,
        password,
        linkedEmail,
        dateCreated,
        expiryDate,
        linkedPhone,
        linkedUrl,
        remarks,
        details: Object.fromEntries(
          activeCategory.fields
            .filter((field) => details[field.key]?.trim())
            .map((field) => [field.key, details[field.key].trim()]),
        ),
      });
      if (user) await clearPasswordDraftRecord(user.uid);
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save password entry.');
    } finally {
      setBusy(false);
    }
  };

  const chooseCategory = (next: PasswordCategory) => {
    if (next === category) return;
    setCategory(next);
  };

  const handleDetailChange = (key: string, value: string) => {
    setDetails((previous) => ({ ...previous, [key]: value }));
  };

  const toggleAutoSave = () => {
    const next = !autoSaveDraft;
    setAutoSaveDraft(next);
    try {
      localStorage.setItem(AUTOSAVE_PREF_KEY, String(next));
    } catch {
      // Ignore storage errors; autosave remains in memory for this view.
    }
    if (!next && user) void clearPasswordDraftRecord(user.uid);
  };

  useEffect(() => {
    if (!showForm || !vaultLockAt) {
      setLockRemainingMs(null);
      return;
    }
    const tick = () => setLockRemainingMs(Math.max(0, vaultLockAt - Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [showForm, vaultLockAt]);

  useEffect(() => {
    if (!user || !masterKey || showForm) return;
    let cancelled = false;

    getPasswordDraftRecord(user.uid)
      .then(async (record) => {
        if (!record || cancelled) return;
        const draft = await decryptDraftPayload<PasswordFormDraft>(record.blob, masterKey);
        if (cancelled) return;
        const existing = draft.editingId
          ? (vault?.passwords ?? []).find((item) => item.id === draft.editingId) ?? null
          : null;
        setEditing(existing);
        setCategory(draft.category ?? 'utilities_others');
        setServiceApp(draft.serviceApp);
        setKeyUsername(draft.keyUsername);
        setPassword(draft.password);
        setLinkedEmail(draft.linkedEmail);
        setDateCreated(draft.dateCreated);
        setExpiryDate(draft.expiryDate);
        setLinkedPhone(draft.linkedPhone);
        setLinkedUrl(draft.linkedUrl);
        setRemarks(draft.remarks);
        setDetails(draft.details ?? {});
        setDraftRestored(true);
        setShowForm(true);
      })
      .catch(() => {
        // Ignore stale or undecryptable drafts.
      });

    return () => {
      cancelled = true;
    };
  }, [masterKey, showForm, user, vault?.passwords]);

  useEffect(() => {
    if (!showForm || !autoSaveDraft || !user || !masterKey) return;
    const hasContent =
      Boolean(serviceApp.trim()) ||
      Boolean(keyUsername) ||
      Boolean(password) ||
      Boolean(linkedEmail) ||
      Boolean(linkedPhone) ||
      Boolean(linkedUrl) ||
      Boolean(remarks) ||
      Object.values(details).some((value) => value.trim());
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      const draft: PasswordFormDraft = {
        editingId: editing?.id,
        category,
        serviceApp,
        keyUsername,
        password,
        linkedEmail,
        dateCreated,
        expiryDate,
        linkedPhone,
        linkedUrl,
        remarks,
        details,
      };
      void encryptDraftPayload(draft, masterKey).then((blob) =>
        savePasswordDraftRecord({
          uid: user.uid,
          blob,
          updatedAt: new Date().toISOString(),
        }),
      );
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    autoSaveDraft,
    category,
    dateCreated,
    details,
    editing?.id,
    expiryDate,
    keyUsername,
    linkedEmail,
    linkedPhone,
    linkedUrl,
    masterKey,
    password,
    remarks,
    serviceApp,
    showForm,
    user,
  ]);

  const handleDelete = async (item: PasswordEntry) => {
    if (!window.confirm(`Delete password entry for "${item.serviceApp}"?`)) return;
    setError(null);
    try {
      await deletePassword(item.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete password entry.');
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

  const columns: Column<PasswordEntry>[] = [
    {
      header: 'Category',
      render: (item) => {
        const config = getPasswordCategoryConfig(item.category);
        return (
          <span className="inline-flex items-center gap-1.5">
            <config.icon className="h-3.5 w-3.5" />
            {config.shortLabel}
          </span>
        );
      },
    },
    { header: 'Service', render: (item) => item.serviceApp },
    {
      header: 'Username',
      render: (item) => <MaskedField compact label="Key / Username" value={item.keyUsername} />,
    },
    {
      header: 'Password',
      render: (item) => <MaskedField compact label="Password" value={item.password} />,
    },
    {
      header: 'Expiry',
      render: (item) => {
        const badge = getExpiryBadge(item.expiryDate);
        return (
          <div className="space-y-1 whitespace-nowrap text-xs">
            <div>{item.expiryDate || '—'}</div>
            {badge && (
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.cls}`}>
                {badge.label}
              </span>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <Layout
      title="Password Manager"
      onSync={onManualSync}
      onBack={showForm ? closeForm : undefined}
      footer={showForm ? undefined : <DriveStorageNote />}
    >
      <AuthGate pageTitle="Password Manager">
        <div className="space-y-4">
          {!showForm && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search service, category or detail…"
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
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] ${
                    categoryFilter === 'all'
                      ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  All
                </button>
                {PASSWORD_CATEGORIES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategoryFilter(item.id)}
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] ${
                      categoryFilter === item.id
                        ? item.badgeClass
                        : 'border-slate-700 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <item.icon className="h-3 w-3" />
                      {item.shortLabel}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!showForm && errorBox}

          {showForm && (
            <form
              onSubmit={handleSave}
              className="space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-4"
            >
              <div className="relative flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="pr-9 text-sm font-semibold text-slate-100">
                  {editing ? 'Edit Password' : 'New Password'}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {lockRemainingMs !== null && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        isLockUrgent
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      Locks in {formatCountdown(lockRemainingMs)}
                    </span>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoSaveDraft}
                    onClick={toggleAutoSave}
                    className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-300"
                  >
                    Auto-save draft
                    <span
                      aria-hidden="true"
                      className={`relative h-5 w-9 rounded-full transition ${
                        autoSaveDraft ? 'bg-emerald-500' : 'bg-slate-600'
                      }`}
                    >
                      <span
                        className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                          autoSaveDraft ? 'translate-x-4' : ''
                        }`}
                      />
                    </span>
                    <span aria-hidden="true" className="w-5 text-left">
                      {autoSaveDraft ? 'On' : 'Off'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={closeForm}
                    aria-label="Discard and go back"
                    className="absolute right-0 top-0 flex items-center justify-center rounded-lg p-1 text-slate-400 hover:bg-slate-800 sm:static"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {draftRestored && (
                <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                  Restored your encrypted unsaved password draft from before the vault locked.
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Category *</label>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {PASSWORD_CATEGORIES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => chooseCategory(item.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left text-xs font-medium ${
                        category === item.id
                          ? `${item.badgeClass} ring-1 ring-sky-400/50`
                          : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <item.icon className="h-3.5 w-3.5 shrink-0" />
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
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
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                    spellCheck={false}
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
                    autoComplete="new-password"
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

                {activeCategory.fields.map((field) => (
                  <div
                    key={field.key}
                    className={`space-y-1 ${field.fullWidth ? 'sm:col-span-2' : ''}`}
                  >
                    <label className="block text-xs font-medium text-slate-300">
                      {field.label}
                    </label>
                    {field.type === 'secret' ? (
                      <MaskedInput
                        label={field.label}
                        value={details[field.key] ?? ''}
                        onChange={(value) => handleDetailChange(field.key, value)}
                        placeholder={field.placeholder}
                      />
                    ) : field.options ? (
                      <select
                        value={details[field.key] ?? ''}
                        onChange={(event) => handleDetailChange(field.key, event.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                      >
                        <option value="">Choose…</option>
                        {field.options.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field.type ?? 'text'}
                        value={details[field.key] ?? ''}
                        onChange={(event) => handleDetailChange(field.key, event.target.value)}
                        placeholder={field.placeholder}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                    )}
                  </div>
                ))}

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
                  {busy ? 'Saving…' : 'Save Password'}
                </button>
              </div>
            </form>
          )}

          {!showForm && items.length > 0 && <ViewToggle view={view} onChange={setView} />}

          {showForm ? null : items.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              No password entries yet. Tap <strong>Add</strong> to store your first credential.
            </div>
          ) : view === 'table' ? (
            <RecordsTable
              items={items}
              columns={columns}
              nameOf={(item) => item.serviceApp}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const isTemplateMatch = templateNames.has(item.password);
                const expiryBadge = getExpiryBadge(item.expiryDate);
                const itemCategory = getPasswordCategoryConfig(item.category);
                const CategoryIcon = itemCategory.icon;

                return (
                  <div
                    key={item.id}
                    className={`space-y-3 rounded-2xl border p-4 ${itemCategory.cardBorderClass} ${itemCategory.cardBgClass}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${itemCategory.iconClass}`}>
                          <CategoryIcon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-100">
                            {item.serviceApp}
                          </h3>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${itemCategory.badgeClass}`}>
                            {itemCategory.shortLabel}
                          </span>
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

                    {itemCategory.fields.some((field) => item.details?.[field.key]) && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {itemCategory.fields.map((field) => {
                          const value = item.details?.[field.key];
                          if (!value) return null;
                          return field.type === 'secret' ? (
                            <MaskedField key={field.key} label={field.label} value={value} />
                          ) : (
                            <div key={field.key} className="space-y-1">
                              <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
                                {field.label}
                              </div>
                              <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-200">
                                {value}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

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
