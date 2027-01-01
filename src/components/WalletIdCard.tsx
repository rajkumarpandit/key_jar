import { Cpu, Eye, EyeOff, Pencil, Shield, Trash2, Wifi } from 'lucide-react';
import {
  useEffect,
  useId,
  useState,
  type CSSProperties,
  type ClipboardEvent,
  type DragEvent,
  type MouseEvent,
} from 'react';
import { getIdCategoryConfig } from '../pages/idSchemas.ts';
import { useVaultStore } from '../store/useVaultStore.ts';
import type { IdEntry } from '../types/vault.ts';

interface WalletIdCardProps {
  item: IdEntry;
  expiryBadge: { label: string; cls: string } | null;
  onEdit: (item: IdEntry) => void;
  onDelete: (item: IdEntry) => void;
}

const ANTI_COPY_STYLE: CSSProperties = {
  userSelect: 'none',
  WebkitUserSelect: 'none',
  WebkitTouchCallout: 'none',
};

function blockAction(e: ClipboardEvent | MouseEvent | DragEvent): void {
  e.preventDefault();
}

function maskText(value: string | undefined, fallback = '••••••••'): string {
  if (!value) return '—';
  return fallback;
}

function formatMaskedCardNumber(value: string, revealed: boolean): string {
  if (revealed) {
    const compact = value.replace(/\s+/g, '');
    if (/^\d{12,19}$/.test(compact)) {
      return compact.replace(/(.{4})/g, '$1 ').trim();
    }
    return value;
  }
  return '••••  ••••  ••••  ••••';
}

export function WalletIdCard({ item, expiryBadge, onEdit, onDelete }: WalletIdCardProps) {
  const cardRevealId = useId();
  const activeUnmaskedFieldId = useVaultStore((s) => s.activeUnmaskedFieldId);
  const setActiveUnmaskedField = useVaultStore((s) => s.setActiveUnmaskedField);
  const revealSeconds = useVaultStore((s) => s.settings.revealSeconds) || 3;
  const revealDurationMs = revealSeconds * 1000;
  const [remainingMs, setRemainingMs] = useState(0);

  const isRevealed = activeUnmaskedFieldId === cardRevealId && remainingMs > 0;

  useEffect(() => {
    if (activeUnmaskedFieldId !== cardRevealId) {
      setRemainingMs(0);
      return;
    }

    const expiresAt = Date.now() + revealDurationMs;
    setRemainingMs(revealDurationMs);

    const interval = window.setInterval(() => {
      const left = expiresAt - Date.now();
      if (left <= 0) {
        setRemainingMs(0);
        setActiveUnmaskedField(null);
      } else {
        setRemainingMs(left);
      }
    }, 100);

    const handleHide = () => {
      if (document.visibilityState === 'hidden') {
        setRemainingMs(0);
        setActiveUnmaskedField(null);
      }
    };
    const handleBlur = () => {
      setRemainingMs(0);
      setActiveUnmaskedField(null);
    };

    document.addEventListener('visibilitychange', handleHide);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleHide);
      window.removeEventListener('blur', handleBlur);
    };
  }, [activeUnmaskedFieldId, cardRevealId, revealDurationMs, setActiveUnmaskedField]);

  const handleToggleReveal = () => {
    if (isRevealed) {
      setRemainingMs(0);
      setActiveUnmaskedField(null);
    } else {
      setActiveUnmaskedField(cardRevealId);
    }
  };

  const progressPct = isRevealed
    ? Math.max(0, Math.min(100, (remainingMs / revealDurationMs) * 100))
    : 0;
  const secondsLeft = Math.ceil(remainingMs / 1000);

  const category = item.category ?? 'others';
  const cfg = getIdCategoryConfig(category);
  const d = item.details ?? {};

  const val = (v?: string, masked = '••••••••') => (isRevealed ? v || '—' : maskText(v, masked));

  const renderCardFace = () => {
    switch (category) {
      case 'credit_card':
        return (
          <div className="relative overflow-hidden rounded-2xl border border-slate-700/80 bg-gradient-to-br from-zinc-900 via-slate-900 to-indigo-950 p-5 text-slate-100 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-300">
                  Credit / Debit Card
                </div>
                <div className="mt-0.5 text-base font-bold tracking-tight text-white">
                  {item.serviceName}
                </div>
              </div>
              <div className="flex items-center gap-2 text-amber-300/90">
                <Wifi className="h-4 w-4 rotate-90" />
                <Cpu className="h-6 w-6" />
              </div>
            </div>

            <div className="mt-5 font-mono text-lg tracking-widest text-amber-100">
              {formatMaskedCardNumber(item.idNumber, isRevealed)}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-[10px] uppercase text-slate-400">Valid Thru</div>
                <div className="font-mono text-slate-200">{val(item.expiryDate, '••/••')}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">CVV</div>
                <div className="font-mono text-amber-200">{val(d.cvv, '•••')}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">PIN</div>
                <div className="font-mono text-amber-200">{val(d.pin, '••••')}</div>
              </div>
            </div>

            <div className="mt-4 flex items-end justify-between border-t border-white/10 pt-3 text-xs">
              <div>
                <div className="text-[10px] uppercase text-slate-400">Cardholder</div>
                <div className="font-medium uppercase tracking-wide text-slate-200">
                  {val(d.holderName, '•••••••• ••••••')}
                </div>
              </div>
              <div className="text-right font-bold uppercase tracking-wider text-indigo-300">
                {d.network || 'CARD'}
              </div>
            </div>
          </div>
        );

      case 'metro_card':
        return (
          <div className="relative overflow-hidden rounded-2xl border border-cyan-500/35 bg-gradient-to-br from-slate-800 via-slate-900 to-cyan-950 p-5 text-slate-100 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-300">
                  One Nation · Transit Card
                </div>
                <div className="mt-0.5 text-base font-bold text-white">{item.serviceName}</div>
              </div>
              <div className="flex items-center gap-2 text-cyan-300">
                <Wifi className="h-4 w-4 rotate-90" />
                <Cpu className="h-6 w-6 text-amber-300" />
              </div>
            </div>

            <div className="mt-5 font-mono text-lg tracking-widest text-cyan-100">
              {formatMaskedCardNumber(item.idNumber, isRevealed)}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-[10px] uppercase text-slate-400">Valid Thru</div>
                <div className="font-mono">{val(item.expiryDate, '••/••')}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Kit No.</div>
                <div className="font-mono text-cyan-200">{val(d.kitNo, '••••••••')}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">CVV</div>
                <div className="font-mono text-cyan-200">{val(d.cvv, '•••')}</div>
              </div>
            </div>

            {d.helpline && (
              <div className="mt-3 border-t border-white/10 pt-2 text-[11px] text-slate-400">
                Helpdesk: {val(d.helpline)}
              </div>
            )}
          </div>
        );

      case 'pan':
        return (
          <div className="relative overflow-hidden rounded-2xl border border-sky-400/40 bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950 p-5 text-slate-100 shadow-xl">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-300">
                  Income Tax Department
                </div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Permanent Account Number
                </div>
              </div>
              <span className="rounded-md border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                PAN
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2 text-xs">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">PAN Number</div>
                  <div className="font-mono text-base font-bold tracking-[0.2em] text-amber-200">
                    {val(item.idNumber, '••••••••••')}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Name</div>
                  <div className="font-semibold uppercase text-slate-100">
                    {val(d.fullName || item.serviceName)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Father&apos;s Name</div>
                  <div className="uppercase text-slate-200">{val(d.fathersName)}</div>
                </div>
                <div className="flex gap-4">
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">Date of Birth</div>
                    <div className="font-mono text-slate-200">{val(d.dob, '••/••/••••')}</div>
                  </div>
                  {item.issueDate && (
                    <div>
                      <div className="text-[10px] uppercase text-slate-400">Issued</div>
                      <div className="font-mono text-slate-300">{val(item.issueDate)}</div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-lg border border-sky-400/25 bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-500">
                ID
              </div>
            </div>
          </div>
        );

      case 'aadhaar':
        return (
          <div className="relative overflow-hidden rounded-2xl border border-amber-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/40 text-slate-100 shadow-xl">
            <div className="grid h-1.5 grid-cols-3">
              <div className="bg-amber-500/80" />
              <div className="bg-slate-200/80" />
              <div className="bg-emerald-500/80" />
            </div>
            <div className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-200">
                  Government of India · Aadhaar
                </div>
                <span className="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  UIDAI
                </span>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-16 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/70 text-[10px] text-slate-500">
                  PHOTO
                </div>
                <div className="min-w-0 flex-1 space-y-1 text-xs">
                  <div className="font-semibold text-slate-100">
                    {val(d.fullName || item.serviceName)}
                  </div>
                  <div className="text-slate-300">DOB: {val(d.dob, '••/••/••••')}</div>
                  <div className="text-slate-300">Gender: {val(d.gender, '••••')}</div>
                  {item.issueDate && (
                    <div className="text-slate-400">Issued: {val(item.issueDate)}</div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-amber-500/20 bg-slate-950/60 py-2 text-center font-mono text-lg font-bold tracking-[0.22em] text-amber-200">
                {val(item.idNumber, '••••  ••••  ••••')}
              </div>

              {d.address && (
                <div className="text-[11px] leading-relaxed text-slate-400">
                  Address: {val(d.address, '•••••••• •••••••• ••••••')}
                </div>
              )}
            </div>
          </div>
        );

      case 'passport':
        return (
          <div className="relative overflow-hidden rounded-2xl border border-blue-500/40 bg-gradient-to-br from-blue-950 via-slate-900 to-slate-950 p-5 text-slate-100 shadow-xl">
            <div className="flex items-center justify-between border-b border-blue-400/20 pb-2">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-200">
                Passport · {d.countryCode || 'INTL'}
              </div>
              <div className="font-mono text-xs font-bold text-amber-200">
                {val(item.idNumber, '••••••••')}
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5 text-xs">
              <div className="col-span-2">
                <div className="text-[10px] uppercase text-slate-400">Name</div>
                <div className="font-semibold uppercase text-slate-100">
                  {val(d.fullName || item.serviceName)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Date of Birth</div>
                <div className="font-mono">{val(d.dob, '••/••/••••')}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Place of Birth</div>
                <div>{val(d.placeOfBirth)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Place of Issue</div>
                <div>{val(d.placeOfIssue)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Issue / Expiry</div>
                <div className="font-mono text-[11px]">
                  {val(item.issueDate, '••••')} → {val(item.expiryDate, '••••')}
                </div>
              </div>
            </div>

            <div className="mt-3 rounded bg-slate-950/70 px-2.5 py-1.5 font-mono text-[10px] tracking-widest text-slate-500">
              {isRevealed
                ? `P<${(d.countryCode || 'IND').toUpperCase()}${(d.fullName || item.serviceName).replace(/\s+/g, '<').toUpperCase()}<<${item.idNumber}`
                : 'P<••••••••••••••••••••••••••••••••••••'}
            </div>
          </div>
        );

      case 'driving_licence':
        return (
          <div className="relative overflow-hidden rounded-2xl border border-yellow-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-yellow-950/35 p-5 text-slate-100 shadow-xl">
            <div className="flex items-center justify-between border-b border-yellow-400/20 pb-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-yellow-300">
                  Motor Driving Licence
                </div>
                <div className="text-xs font-semibold text-slate-200">{item.serviceName}</div>
              </div>
              <Cpu className="h-6 w-6 text-amber-300" />
            </div>

            <div className="mt-3 space-y-2 text-xs">
              <div>
                <div className="text-[10px] uppercase text-slate-400">DL Number</div>
                <div className="font-mono text-base font-bold tracking-wider text-amber-200">
                  {val(item.idNumber, '•••• •••••••••••')}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Holder Name</div>
                  <div className="font-medium">{val(d.fullName)}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">DOB / Blood Group</div>
                  <div>
                    {val(d.dob, '••/••/••••')} {d.bloodGroup ? `· ${val(d.bloodGroup, '••')}` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Class (COV)</div>
                  <div>{val(d.vehicleClass)}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">DOI / Valid Till</div>
                  <div className="font-mono text-[11px]">
                    {val(item.issueDate, '••••')} → {val(item.expiryDate, '••••')}
                  </div>
                </div>
              </div>

              {d.address && (
                <div className="text-[11px] text-slate-400">
                  Address: {val(d.address, '•••••••• ••••••••')}
                </div>
              )}
            </div>
          </div>
        );

      case 'vehicle_rc':
        return (
          <div className="relative overflow-hidden rounded-2xl border border-teal-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/45 p-5 text-slate-100 shadow-xl">
            <div className="flex items-center justify-between border-b border-teal-400/20 pb-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-teal-300">
                  Certificate of Registration (RC)
                </div>
                <div className="text-xs font-semibold text-slate-200">{item.serviceName}</div>
              </div>
              <Cpu className="h-6 w-6 text-amber-300" />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              <div className="col-span-2">
                <div className="text-[10px] uppercase text-slate-400">Registration No.</div>
                <div className="font-mono text-base font-bold tracking-widest text-teal-200">
                  {val(item.idNumber, '••••••••••')}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Owner</div>
                <div>{val(d.ownerName)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Model</div>
                <div>{val(d.model)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Chassis No.</div>
                <div className="font-mono text-amber-200">{val(d.chassisNo, '••••••••••••')}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Engine No.</div>
                <div className="font-mono text-amber-200">{val(d.engineNo, '••••••••••')}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Fuel &amp; Colour</div>
                <div>{val(d.fuelColour)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Reg / Valid Upto</div>
                <div className="font-mono text-[11px]">
                  {val(item.issueDate, '••••')} → {val(item.expiryDate, '••••')}
                </div>
              </div>
            </div>
          </div>
        );

      case 'health_card':
        return (
          <div className="relative overflow-hidden rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-950 p-5 text-slate-100 shadow-xl">
            <div className="flex items-center justify-between border-b border-emerald-400/20 pb-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">
                  Health · Santé
                </div>
                <div className="text-sm font-bold text-white">{item.serviceName}</div>
              </div>
              <Shield className="h-5 w-5 text-emerald-400" />
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div>
                <div className="text-[10px] uppercase text-slate-400">Health Card Number</div>
                <div className="font-mono text-lg font-bold tracking-wider text-emerald-200">
                  {val(item.idNumber, '•••• - ••• - ••• - ••')}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Holder Name</div>
                  <div className="font-semibold uppercase">{val(d.holderName)}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">DOB / Version</div>
                  <div className="font-mono">
                    {val(d.dob, '••/••/••••')} {d.versionCode ? `· ${val(d.versionCode, '••')}` : ''}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-[10px] uppercase text-slate-400">Issued / Expires</div>
                  <div className="font-mono">
                    {val(item.issueDate, '••••')} → {val(item.expiryDate, '••••')}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="relative overflow-hidden rounded-2xl border border-slate-700 bg-gradient-to-br from-slate-900 to-slate-950 p-5 text-slate-100 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="text-base font-bold text-white">{item.serviceName}</div>
              <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                ID
              </span>
            </div>
            <div className="mt-4 font-mono text-lg tracking-wider text-amber-200">
              {val(item.idNumber, '••••••••••••')}
            </div>
            {(item.issueDate || item.expiryDate) && (
              <div className="mt-3 text-xs text-slate-400">
                {item.issueDate ? `Issued: ${val(item.issueDate)}` : ''}
                {item.issueDate && item.expiryDate ? ' · ' : ''}
                {item.expiryDate ? `Expires: ${val(item.expiryDate)}` : ''}
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-slate-800/90 bg-slate-950/60 p-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cfg.badgeClass}`}>
            {cfg.label}
          </span>
          {expiryBadge && (
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${expiryBadge.cls}`}>
              {expiryBadge.label}
            </span>
          )}
        </div>

        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => onEdit(item)}
            aria-label={`Edit ${item.serviceName}`}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(item)}
            aria-label={`Delete ${item.serviceName}`}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        style={ANTI_COPY_STYLE}
        onCopy={blockAction}
        onCut={blockAction}
        onContextMenu={blockAction}
        onDragStart={blockAction}
        className="select-none"
      >
        {renderCardFace()}
      </div>

      {item.additionalInfo && (
        <div
          style={ANTI_COPY_STYLE}
          onCopy={blockAction}
          onCut={blockAction}
          onContextMenu={blockAction}
          className="select-none rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-xs text-slate-300"
        >
          <span className="text-slate-500">Additional Info: </span>
          {isRevealed ? item.additionalInfo : '•••••••• ••••••••'}
        </div>
      )}

      <div className="space-y-1.5">
        <button
          type="button"
          onClick={handleToggleReveal}
          className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
            isRevealed
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              : 'border-slate-700 bg-slate-900 text-sky-300 hover:border-sky-500/40 hover:bg-slate-800'
          }`}
        >
          {isRevealed ? (
            <>
              <EyeOff className="h-4 w-4" />
              <span>Hide Card Values ({secondsLeft}s)</span>
            </>
          ) : (
            <>
              <Eye className="h-4 w-4" />
              <span>Show Card Values ({revealSeconds}s)</span>
            </>
          )}
        </button>

        {isRevealed && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-amber-400 transition-all duration-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
