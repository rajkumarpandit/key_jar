import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useId, useState, type CSSProperties, type ClipboardEvent, type DragEvent, type MouseEvent } from 'react';
import { useVaultStore } from '../store/useVaultStore.ts';

const REVEAL_DURATION_MS = 3000;
const TICK_MS = 100;

interface MaskedFieldProps {
  label: string;
  value: string;
  emptyPlaceholder?: string;
}

const ANTI_COPY_STYLE: CSSProperties = {
  userSelect: 'none',
  WebkitUserSelect: 'none',
  WebkitTouchCallout: 'none',
};

function blockAction(e: ClipboardEvent | MouseEvent | DragEvent): void {
  e.preventDefault();
}

/**
 * Sensitive field display:
 * - Masked by default (`••••••••••`).
 * - Reveals plaintext for 3 seconds on tap, then auto-masks.
 * - Only one field in the app may be unmasked at a time.
 * - Blocks copy/cut/context-menu/drag and auto-masks on tab blur or background.
 */
export function MaskedField({ label, value, emptyPlaceholder = '(blank)' }: MaskedFieldProps) {
  const fieldId = useId();
  const activeUnmaskedFieldId = useVaultStore((s) => s.activeUnmaskedFieldId);
  const setActiveUnmaskedField = useVaultStore((s) => s.setActiveUnmaskedField);
  const [remainingMs, setRemainingMs] = useState(0);

  const isRevealed = activeUnmaskedFieldId === fieldId && remainingMs > 0;

  useEffect(() => {
    if (activeUnmaskedFieldId !== fieldId) {
      setRemainingMs(0);
      return;
    }

    const expiresAt = Date.now() + REVEAL_DURATION_MS;
    setRemainingMs(REVEAL_DURATION_MS);

    const interval = window.setInterval(() => {
      const left = expiresAt - Date.now();
      if (left <= 0) {
        setRemainingMs(0);
        setActiveUnmaskedField(null);
      } else {
        setRemainingMs(left);
      }
    }, TICK_MS);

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
  }, [activeUnmaskedFieldId, fieldId, setActiveUnmaskedField]);

  const handleToggle = () => {
    if (isRevealed) {
      setRemainingMs(0);
      setActiveUnmaskedField(null);
    } else {
      setActiveUnmaskedField(fieldId);
    }
  };

  const progressPct = isRevealed ? Math.max(0, Math.min(100, (remainingMs / REVEAL_DURATION_MS) * 100)) : 0;
  const secondsLeft = Math.ceil(remainingMs / 1000);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {label}
        </span>
        {isRevealed && (
          <span className="text-xs font-medium text-amber-400">
            Hiding in {secondsLeft}s
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
        <span
          style={ANTI_COPY_STYLE}
          onCopy={blockAction}
          onCut={blockAction}
          onContextMenu={blockAction}
          onDragStart={blockAction}
          className={`min-w-0 flex-1 select-none break-all font-mono text-sm ${
            isRevealed ? 'text-amber-200' : 'tracking-widest text-slate-400'
          }`}
        >
          {!value
            ? emptyPlaceholder
            : isRevealed
              ? value
              : '••••••••••'}
        </span>

        {value && (
          <button
            type="button"
            onClick={handleToggle}
            aria-label={isRevealed ? `Hide ${label}` : `Reveal ${label} for 3 seconds`}
            className="shrink-0 rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-sky-300"
          >
            {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>

      {isRevealed && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-amber-400 transition-all duration-100"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}
    </div>
  );
}
