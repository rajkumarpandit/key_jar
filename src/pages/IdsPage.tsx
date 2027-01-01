import { Camera, Clock, Plus, Search, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AuthGate } from '../components/AuthGate.tsx';
import { CameraCaptureModal } from '../components/CameraCaptureModal.tsx';
import { DriveStorageNote } from '../components/DriveStorageNote.tsx';
import { Layout } from '../components/Layout.tsx';
import { MaskedField, MaskedInput } from '../components/MaskedField.tsx';
import { RecordsTable, ViewToggle, type Column, type ListView } from '../components/RecordsTable.tsx';
import { WalletIdCard } from '../components/WalletIdCard.tsx';
import { decryptDraftPayload, encryptDraftPayload } from '../crypto/vaultCrypto.ts';
import { scanCardImageLocally, validIsoDate } from '../services/cardOcr.ts';
import {
  clearIdDraftRecord,
  getIdDraftRecord,
  saveIdDraftRecord,
} from '../services/localDb.ts';
import { useBackLayer } from '../services/navigation.ts';
import { useVaultStore } from '../store/useVaultStore.ts';
import type { IdCategory, IdEntry } from '../types/vault.ts';
import { ID_CATEGORIES, getIdCategoryConfig } from './idSchemas.ts';

interface IdsPageProps {
  onManualSync: () => Promise<void>;
}

interface IdFormDraft {
  editingId?: string;
  category: IdCategory;
  serviceName: string;
  idNumber: string;
  issueDate: string;
  expiryDate: string;
  details: Record<string, string>;
  additionalInfo: string;
}

const AUTOSAVE_PREF_KEY = 'passpocket_autosave_id_draft';

/** Drops a stored date of birth that the date input cannot hold. */
function usableDetails(details: Record<string, string> = {}): Record<string, string> {
  return details.dob ? { ...details, dob: validIsoDate(details.dob) } : { ...details };
}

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
  if (diffDays <= 60) {
    return {
      label: `Expires in ${diffDays}d`,
      cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    };
  }
  return null;
}

export function IdsPage({ onManualSync }: IdsPageProps) {
  const user = useVaultStore((s) => s.user);
  const masterKey = useVaultStore((s) => s.masterKey);
  const vault = useVaultStore((s) => s.vault);
  const vaultLockAt = useVaultStore((s) => s.vaultLockAt);
  const upsertIdEntry = useVaultStore((s) => s.upsertIdEntry);
  const deleteIdEntry = useVaultStore((s) => s.deleteIdEntry);

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<IdEntry | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [category, setCategory] = useState<IdCategory>('credit_card');
  const [serviceName, setServiceName] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [details, setDetails] = useState<Record<string, string>>({});
  const [additionalInfo, setAdditionalInfo] = useState('');

  const [autoSaveDraft, setAutoSaveDraft] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTOSAVE_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [draftRestored, setDraftRestored] = useState(false);
  const [lockRemainingMs, setLockRemainingMs] = useState<number | null>(null);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ListView>('cards');

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const activeConfig = useMemo(() => getIdCategoryConfig(category), [category]);

  const discardAndCloseForm = () => {
    setShowForm(false);
    setDraftRestored(false);
    setScanNotice(null);
    setError(null);
    if (user) {
      void clearIdDraftRecord(user.uid);
    }
  };

  useBackLayer(showForm, discardAndCloseForm);

  // Live countdown for Vault Auto-Lock while form is open.
  useEffect(() => {
    if (!showForm || !vaultLockAt) {
      setLockRemainingMs(null);
      return;
    }
    const tick = () => setLockRemainingMs(Math.max(0, vaultLockAt - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [showForm, vaultLockAt]);

  // Restore any encrypted half-filled draft saved before the vault locked.
  useEffect(() => {
    if (!user || !masterKey || showForm) return;
    let cancelled = false;

    getIdDraftRecord(user.uid)
      .then(async (rec) => {
        if (!rec || cancelled) return;
        const draft = await decryptDraftPayload<IdFormDraft>(rec.blob, masterKey);
        if (cancelled) return;
        const existingEntry = draft.editingId
          ? (vault?.ids ?? []).find((i) => i.id === draft.editingId) ?? null
          : null;
        setEditing(existingEntry);
        setCategory(draft.category);
        setServiceName(draft.serviceName);
        setIdNumber(draft.idNumber);
        setIssueDate(validIsoDate(draft.issueDate));
        setExpiryDate(validIsoDate(draft.expiryDate));
        setDetails(usableDetails(draft.details));
        setAdditionalInfo(draft.additionalInfo);
        setDraftRestored(true);
        setShowForm(true);
      })
      .catch(() => {
        // Ignore stale or undecryptable drafts cleanly.
      });

    return () => {
      cancelled = true;
    };
  }, [user, masterKey, showForm, vault?.ids]);

  // Persist encrypted draft on edits when Auto-Save is enabled.
  useEffect(() => {
    if (!showForm || !autoSaveDraft || !user || !masterKey) return;
    const hasContent =
      (Boolean(serviceName.trim()) && serviceName !== activeConfig.defaultName) ||
      Boolean(idNumber) ||
      Boolean(issueDate) ||
      Boolean(expiryDate) ||
      Boolean(additionalInfo.trim()) ||
      Object.values(details).some((v) => v.trim().length > 0);
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      const payload: IdFormDraft = {
        editingId: editing?.id,
        category,
        serviceName,
        idNumber,
        issueDate,
        expiryDate,
        details,
        additionalInfo,
      };
      void encryptDraftPayload(payload, masterKey).then((blob) =>
        saveIdDraftRecord({
          uid: user.uid,
          blob,
          updatedAt: new Date().toISOString(),
        }),
      );
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    showForm,
    autoSaveDraft,
    user,
    masterKey,
    editing?.id,
    category,
    activeConfig.defaultName,
    serviceName,
    idNumber,
    issueDate,
    expiryDate,
    details,
    additionalInfo,
  ]);

  const toggleAutoSave = () => {
    const next = !autoSaveDraft;
    setAutoSaveDraft(next);
    try {
      localStorage.setItem(AUTOSAVE_PREF_KEY, String(next));
    } catch {
      // ignore storage errors
    }
    if (!next && user) {
      void clearIdDraftRecord(user.uid);
    }
  };

  const processCardImage = async (file: File | Blob) => {
    setScanning(true);
    setScanProgress(0);
    setScanNotice(null);
    setError(null);

    try {
      const parsed = await scanCardImageLocally(file, category, setScanProgress);
      let filledCount = 0;

      if (parsed.serviceName && !serviceName.trim()) {
        setServiceName(parsed.serviceName);
        filledCount++;
      }
      if (parsed.idNumber && !idNumber.trim()) {
        setIdNumber(parsed.idNumber);
        filledCount++;
      }
      if (parsed.issueDate && !issueDate) {
        setIssueDate(parsed.issueDate);
        filledCount++;
      }
      if (parsed.expiryDate && !expiryDate) {
        setExpiryDate(parsed.expiryDate);
        filledCount++;
      }

      const detailUpdates: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed.details)) {
        if (v && !details[k]?.trim()) {
          detailUpdates[k] = v;
          filledCount++;
        }
      }
      if (Object.keys(detailUpdates).length > 0) {
        setDetails((prev) => ({ ...prev, ...detailUpdates }));
      }

      const detectedSomething = [
        parsed.serviceName,
        parsed.idNumber,
        parsed.issueDate,
        parsed.expiryDate,
        ...Object.values(parsed.details),
      ].some(Boolean);

      setScanNotice(
        filledCount > 0
          ? `Detected ${filledCount} field(s) locally on your device — please review before saving.`
          : detectedSomething
            ? 'Card was read, but the matching fields already have values, so nothing was changed. Clear a field and upload again to replace it.'
            : 'No matching fields were auto-detected. Please enter details manually.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `Auto-detect failed: ${err.message}`
          : 'Auto-detect failed. Please enter details manually.',
      );
    } finally {
      setScanning(false);
    }
  };

  const handleImageSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processCardImage(file);
  };

  const closeCameraModal = useCallback(() => {
    setCameraModalOpen(false);
  }, []);

  const handleFallbackToFilePicker = useCallback(() => {
    cameraInputRef.current?.click();
  }, []);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = vault?.ids ?? [];
    if (!q) return list;
    return list.filter((i) => {
      const cfg = getIdCategoryConfig(i.category);
      return (
        i.serviceName.toLowerCase().includes(q) ||
        cfg.label.toLowerCase().includes(q) ||
        (i.additionalInfo ?? '').toLowerCase().includes(q)
      );
    });
  }, [vault?.ids, query]);

  const openAdd = () => {
    setEditing(null);
    setCategory('credit_card');
    setServiceName(getIdCategoryConfig('credit_card').defaultName);
    setIdNumber('');
    setIssueDate('');
    setExpiryDate('');
    setDetails({});
    setAdditionalInfo('');
    setDraftRestored(false);
    setScanNotice(null);
    setError(null);
    setShowForm(true);
    window.scrollTo(0, 0);
  };

  const openEdit = (item: IdEntry) => {
    setEditing(item);
    setCategory(item.category ?? 'others');
    setServiceName(item.serviceName);
    setIdNumber(item.idNumber);
    setIssueDate(validIsoDate(item.issueDate ?? ''));
    setExpiryDate(validIsoDate(item.expiryDate ?? ''));
    setDetails(usableDetails(item.details));
    setAdditionalInfo(item.additionalInfo ?? '');
    setDraftRestored(false);
    setScanNotice(null);
    setError(null);
    setShowForm(true);
    window.scrollTo(0, 0);
  };

  // The suggested name follows the type; a name the user typed is left alone.
  const chooseCategory = (next: IdCategory) => {
    if (!serviceName.trim() || serviceName === activeConfig.defaultName) {
      setServiceName(getIdCategoryConfig(next).defaultName);
    }
    setCategory(next);
  };

  const handleDetailChange = (key: string, value: string) => {
    setDetails((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim() || !idNumber) {
      setError(`${activeConfig.serviceNameLabel.replace(' *', '')} and ${activeConfig.idNumberLabel.replace(' *', '')} are required.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await upsertIdEntry({
        id: editing?.id,
        category,
        serviceName: serviceName.trim(),
        idNumber,
        issueDate: activeConfig.showIssueDate ? issueDate : undefined,
        expiryDate: activeConfig.showExpiryDate ? expiryDate : undefined,
        details,
        additionalInfo,
      });
      if (user) {
        await clearIdDraftRecord(user.uid);
      }
      setDraftRestored(false);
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

  const errorBox = error && (
    <div
      role="alert"
      className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
    >
      {error}
    </div>
  );

  const columns: Column<IdEntry>[] = [
    {
      header: 'Card / ID',
      render: (item) => {
        const cfg = getIdCategoryConfig(item.category);
        return (
          <div className="space-y-1">
            <div className="font-medium text-slate-100">{item.serviceName}</div>
            <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium ${cfg.badgeClass}`}>
              {cfg.shortLabel}
            </span>
          </div>
        );
      },
    },
    {
      header: 'ID Number',
      render: (item) => <MaskedField compact label="ID Number" value={item.idNumber} />,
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

  const isLockUrgent = lockRemainingMs !== null && lockRemainingMs <= 15_000;

  return (
    <Layout
      title="ID Manager"
      onSync={onManualSync}
      onBack={showForm ? discardAndCloseForm : undefined}
      footer={showForm ? undefined : <DriveStorageNote />}
    >
      <AuthGate pageTitle="ID Manager">
        <div className="space-y-4">
          {!showForm && (
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search cards & IDs (Credit Card, PAN, Aadhaar…)"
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
              className="space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  {editing ? `Edit ${activeConfig.label}` : 'Add Card / ID'}
                </h2>

                <div className="flex items-center gap-2">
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
                      className={`relative h-5 w-9 shrink-0 rounded-full transition ${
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
                    onClick={discardAndCloseForm}
                    aria-label="Discard and go back"
                    className="flex items-center justify-center rounded-lg p-1 text-slate-400 hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {draftRestored && (
                <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                  Restored your encrypted unsaved draft from before the vault locked.
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">ID / Card Type</label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {ID_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => chooseCategory(cat.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition ${
                        category === cat.id
                          ? `${cat.badgeClass} ring-1 ring-sky-400/50`
                          : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-200">
                      Auto-Detect from Card Photo (On-Device)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Runs 100% locally in your browser — images are never uploaded.
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleImageSelected}
                      className="hidden"
                    />
                    <input
                      ref={uploadInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() => setCameraModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Camera
                    </button>
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() => uploadInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload
                    </button>
                  </div>
                </div>
                {scanning && (
                  <div className="text-xs text-sky-300">
                    Scanning locally on device… {scanProgress}%
                  </div>
                )}
                {scanNotice && !scanning && (
                  <div className="text-xs text-emerald-300">{scanNotice}</div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300">
                    {activeConfig.serviceNameLabel}
                  </label>
                  <input
                    type="text"
                    value={serviceName}
                    onChange={(e) => setServiceName(e.target.value)}
                    // Typing straight away replaces the suggested name.
                    onFocus={(e) => {
                      if (serviceName === activeConfig.defaultName) e.target.select();
                    }}
                    placeholder={activeConfig.serviceNamePlaceholder}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300">
                    {activeConfig.idNumberLabel}
                  </label>
                  <MaskedInput
                    label={activeConfig.idNumberLabel.replace(' *', '')}
                    value={idNumber}
                    onChange={setIdNumber}
                    placeholder={activeConfig.idNumberPlaceholder}
                    required
                  />
                </div>

                {activeConfig.showIssueDate && (
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-300">
                      {activeConfig.issueDateLabel}
                    </label>
                    <input
                      type="date"
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                )}

                {activeConfig.showExpiryDate && (
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-300">
                      {activeConfig.expiryDateLabel}
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                )}

                {activeConfig.fields.map((field) => (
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
                    ) : (
                      <input
                        type={field.type ?? 'text'}
                        autoComplete="off"
                        value={details[field.key] ?? ''}
                        onChange={(e) => handleDetailChange(field.key, e.target.value)}
                        placeholder={field.placeholder}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                    )}
                  </div>
                ))}

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300">
                    Additional Information
                  </label>
                  <textarea
                    rows={3}
                    value={additionalInfo}
                    onChange={(e) => setAdditionalInfo(e.target.value)}
                    placeholder="Billing cycle, statement notes, nominee, or any free-text details…"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <DriveStorageNote boxed />

              {errorBox}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={discardAndCloseForm}
                  className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Discard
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

          {!showForm && items.length > 0 && <ViewToggle view={view} onChange={setView} />}

          {showForm ? null : items.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              No ID entries yet. Tap <strong>Add</strong> to store a card or ID.
            </div>
          ) : view === 'table' ? (
            <RecordsTable
              items={items}
              columns={columns}
              nameOf={(item) => item.serviceName}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <WalletIdCard
                  key={item.id}
                  item={item}
                  expiryBadge={getExpiryBadge(item.expiryDate)}
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </div>
      </AuthGate>
      <CameraCaptureModal
        open={cameraModalOpen}
        onCapture={(blob) => {
          void processCardImage(blob);
        }}
        onFallbackToFilePicker={handleFallbackToFilePicker}
        onClose={closeCameraModal}
      />
    </Layout>
  );
}
