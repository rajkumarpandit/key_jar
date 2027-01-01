import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { deleteAccount } from '../services/authService.ts';
import { VAULT_FILE_NAME, VAULT_FOLDER_NAME } from '../services/driveService.ts';
import { useBackLayer } from '../services/navigation.ts';
import { useVaultStore } from '../store/useVaultStore.ts';

interface DeleteAccountDialogProps {
  isAdmin: boolean;
  onClose: () => void;
}

export function DeleteAccountDialog({ isAdmin, onClose }: DeleteAccountDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const setAccountDeleted = useVaultStore((s) => s.setAccountDeleted);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useBackLayer(true, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  const handleDelete = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
      setAccountDeleted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete your account.');
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="delete-account-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl border border-rose-500/30 bg-slate-900 p-0 text-slate-100 shadow-2xl backdrop:bg-slate-950/80 backdrop:backdrop-blur-sm"
    >
      <div className="space-y-4 p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <h2 id="delete-account-title" className="text-base font-semibold">
            Delete your account?
          </h2>
        </div>

        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
          <li>
            Your record will be <strong>removed from our database</strong>, along with your
            sign-in and the data saved on this device.
          </li>
          <li>
            Your encrypted vault file{' '}
            <span className="font-mono text-xs">
              {VAULT_FOLDER_NAME}/{VAULT_FILE_NAME}
            </span>{' '}
            will <strong>not be deleted by the app</strong>. If you no longer want it, you have to
            delete it from your Google Drive yourself.
          </li>
          <li>
            If you sign up again, that file can be opened with your Master Key. Without the key it
            cannot be opened by anyone.
          </li>
        </ul>

        {isAdmin && (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            You are an administrator. Deleting your account also removes your admin access.
          </p>
        )}

        <p className="text-xs text-slate-500">
          Google will ask you to confirm your account. This cannot be undone.
        </p>

        {error && (
          <p role="alert" className="rounded-xl bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <button
            type="button"
            onClick={handleDelete}
            disabled={busy}
            className="flex-1 rounded-xl bg-rose-500 px-4 py-3 text-sm font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
          >
            {busy ? 'Deleting…' : 'Delete my account'}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex-1 rounded-xl border border-slate-700 px-4 py-3 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            Keep my account
          </button>
        </div>
      </div>
    </dialog>
  );
}
