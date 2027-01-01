import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { TERMS_LAST_UPDATED, TERMS_SECTIONS } from '../content/terms.ts';
import { useBackLayer } from '../services/navigation.ts';

interface TermsModalProps {
  onClose: () => void;
  /** Omit for read-only viewing. */
  onAgree?: () => void;
  closeLabel?: string;
  busy?: boolean;
  error?: string | null;
}

export function TermsModal({
  onClose,
  onAgree,
  closeLabel = 'Close',
  busy,
  error,
}: TermsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useBackLayer(true, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="terms-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-full flex-col open:flex overflow-hidden rounded-t-3xl border border-slate-800 bg-slate-900 p-0 text-slate-100 shadow-2xl backdrop:bg-slate-950/80 backdrop:backdrop-blur-sm sm:m-auto sm:max-h-[85dvh] sm:max-w-lg sm:rounded-3xl"
    >
      <header className="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-4">
        <div>
          <h2 id="terms-title" className="text-base font-semibold">
            Terms &amp; Conditions
          </h2>
          <p className="text-xs text-slate-500">Last updated {TERMS_LAST_UPDATED}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4 text-sm leading-relaxed text-slate-300">
        {TERMS_SECTIONS.map((section, index) => (
          <section key={section.title} className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">
              {index + 1}. {section.title}
            </h3>
            {section.paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
            {section.bullets && (
              <ul className="list-disc space-y-1 pl-5">
                {section.bullets.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {error && (
        <p role="alert" className="bg-rose-500/10 px-5 py-2 text-xs text-rose-200">
          {error}
        </p>
      )}

      <footer className="flex gap-3 border-t border-slate-800 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="flex-1 rounded-xl border border-slate-700 px-4 py-3 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          {closeLabel}
        </button>
        {onAgree && (
          <button
            type="button"
            onClick={onAgree}
            disabled={busy}
            className="flex-1 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'I Agree'}
          </button>
        )}
      </footer>
    </dialog>
  );
}
