import { Eye, EyeOff } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type ClipboardEvent,
  type DragEvent,
  type MouseEvent,
} from 'react';
import { maskText, updateRevealTimes } from '../services/maskedText.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

const TICK_MS = 100;

interface MaskedFieldProps {
  label: string;
  value: string;
  emptyPlaceholder?: string;
  /** Table-cell variant without the label and box. */
  compact?: boolean;
}

const ANTI_COPY_STYLE: CSSProperties = {
  userSelect: 'none',
  WebkitUserSelect: 'none',
  WebkitTouchCallout: 'none',
};

function blockAction(e: ClipboardEvent | MouseEvent | DragEvent): void {
  e.preventDefault();
}

/** Timed reveal shared by sensitive fields; only one in the app is unmasked at a time. */
function useTimedReveal() {
  const fieldId = useId();
  const activeUnmaskedFieldId = useVaultStore((s) => s.activeUnmaskedFieldId);
  const setActiveUnmaskedField = useVaultStore((s) => s.setActiveUnmaskedField);
  const revealSeconds = useVaultStore((s) => s.settings.revealSeconds) || 3;
  const revealDurationMs = revealSeconds * 1000;
  const [remainingMs, setRemainingMs] = useState(0);

  const isRevealed = activeUnmaskedFieldId === fieldId && remainingMs > 0;

  useEffect(() => {
    if (activeUnmaskedFieldId !== fieldId) {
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
  }, [activeUnmaskedFieldId, fieldId, revealDurationMs, setActiveUnmaskedField]);

  const toggleReveal = () => {
    if (isRevealed) {
      setRemainingMs(0);
      setActiveUnmaskedField(null);
    } else {
      setActiveUnmaskedField(fieldId);
    }
  };

  return { isRevealed, remainingMs, revealSeconds, revealDurationMs, toggleReveal };
}

/**
 * Sensitive field display:
 * - Masked by default (`••••••••••`).
 * - Reveals plaintext for 3 seconds on tap, then auto-masks.
 * - Only one field in the app may be unmasked at a time.
 * - Blocks copy/cut/context-menu/drag and auto-masks on tab blur or background.
 */
export function MaskedField({
  label,
  value,
  emptyPlaceholder = '(blank)',
  compact = false,
}: MaskedFieldProps) {
  const { isRevealed, remainingMs, revealSeconds, revealDurationMs, toggleReveal } =
    useTimedReveal();
  const progressPct = isRevealed ? Math.max(0, Math.min(100, (remainingMs / revealDurationMs) * 100)) : 0;
  const secondsLeft = Math.ceil(remainingMs / 1000);

  const valueSpan = (
    <span
      style={ANTI_COPY_STYLE}
      onCopy={blockAction}
      onCut={blockAction}
      onContextMenu={blockAction}
      onDragStart={blockAction}
      className={`min-w-0 flex-1 select-none break-all font-mono ${compact ? 'text-xs' : 'text-sm'} ${
        isRevealed ? 'text-amber-200' : 'tracking-widest text-slate-400'
      }`}
    >
      {!value
        ? compact
          ? '—'
          : emptyPlaceholder
        : isRevealed
          ? value
          : compact
            ? '••••••'
            : '••••••••••'}
    </span>
  );

  const toggle = value && (
    <button
      type="button"
      onClick={toggleReveal}
      aria-label={isRevealed ? `Hide ${label}` : `Reveal ${label} for ${revealSeconds} seconds`}
      className="flex shrink-0 items-center justify-center rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-sky-300"
    >
      {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  const countdown = isRevealed && (
    <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
      <div
        className="h-full bg-amber-400 transition-all duration-100"
        style={{ width: `${progressPct}%` }}
      />
    </div>
  );

  if (compact) {
    return (
      <div className="w-24 space-y-1">
        <div className="flex items-center justify-between gap-1">
          {valueSpan}
          {toggle}
        </div>
        {countdown}
      </div>
    );
  }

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
        {valueSpan}
        {toggle}
      </div>

      {countdown}
    </div>
  );
}

const TYPED_REVEAL_MS = 2000;

interface MaskedInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}

/**
 * Sensitive text input:
 * - Each typed character stays readable for 2 seconds, then masks itself.
 * - Values filled in any other way (edit, draft, card scan) start masked.
 * - The eye button reveals the whole value, with the same rules as `MaskedField`.
 *
 * The input's own text is transparent and a masked copy is drawn over it, so the
 * caret, selection and editing stay native.
 */
export function MaskedInput({ label, value, onChange, placeholder, required }: MaskedInputProps) {
  const { isRevealed, revealSeconds, toggleReveal } = useTimedReveal();
  const inputRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const typedRef = useRef({ value, times: [] as number[] });
  const [, setTick] = useState(0);

  if (typedRef.current.value !== value) {
    typedRef.current = { value, times: [] };
  }

  const now = Date.now();
  const { times } = typedRef.current;
  const pending = times.filter((t) => t > now);
  const nextMaskAt = pending.length > 0 ? Math.min(...pending) : null;

  const maskTypedNow = useCallback(() => {
    typedRef.current.times = [];
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (nextMaskAt === null) return;
    const timer = window.setTimeout(
      () => setTick((n) => n + 1),
      Math.max(0, nextMaskAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [nextMaskAt]);

  useEffect(() => {
    const handleHide = () => {
      if (document.visibilityState === 'hidden') maskTypedNow();
    };
    document.addEventListener('visibilitychange', handleHide);
    window.addEventListener('blur', maskTypedNow);
    return () => {
      document.removeEventListener('visibilitychange', handleHide);
      window.removeEventListener('blur', maskTypedNow);
    };
  }, [maskTypedNow]);

  // Keeps the overlay aligned when a long value scrolls inside the input.
  const syncScroll = () => {
    if (inputRef.current && textRef.current) {
      textRef.current.style.transform = `translateX(-${inputRef.current.scrollLeft}px)`;
    }
  };
  useLayoutEffect(syncScroll);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    typedRef.current = {
      value: next,
      times: updateRevealTimes(
        typedRef.current.value,
        typedRef.current.times,
        next,
        e.target.selectionStart ?? next.length,
        Date.now() + TYPED_REVEAL_MS,
      ),
    };
    onChange(next);
  };

  return (
    <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 pr-1 focus-within:border-sky-500">
      <div className="relative min-w-0 flex-1">
        <input
          ref={inputRef}
          type="text"
          aria-label={label}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          // Spell checkers may send text off the device.
          spellCheck={false}
          value={value}
          onChange={handleChange}
          onScroll={syncScroll}
          onSelect={syncScroll}
          onKeyUp={syncScroll}
          onBlur={() => requestAnimationFrame(syncScroll)}
          onCopy={blockAction}
          onCut={blockAction}
          onDragStart={blockAction}
          placeholder={placeholder}
          required={required}
          className="w-full bg-transparent px-3 py-2 font-mono text-base text-transparent caret-slate-100 placeholder:font-sans placeholder:text-sm placeholder:text-slate-500 focus:outline-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-3 right-3 flex items-center overflow-hidden"
        >
          <span
            ref={textRef}
            className={`whitespace-pre font-mono text-base ${isRevealed ? 'text-amber-200' : 'text-slate-100'}`}
          >
            {isRevealed ? value : maskText(value, times, now)}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          if (isRevealed) maskTypedNow();
          toggleReveal();
        }}
        aria-label={isRevealed ? `Hide ${label}` : `Show ${label} for ${revealSeconds} seconds`}
        className="flex shrink-0 items-center justify-center rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-sky-300"
      >
        {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
