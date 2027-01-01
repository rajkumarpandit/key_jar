import { HardDrive } from 'lucide-react';

export function DriveStorageNote({ boxed = false }: { boxed?: boolean }) {
  return (
    <p
      className={`flex items-start gap-2.5 text-xs leading-relaxed text-slate-400 ${
        boxed ? 'rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3' : 'justify-center'
      }`}
    >
      <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
      <span>
        This data is <strong className="text-slate-200">not saved in the app&apos;s database</strong>.
        It is encrypted and saved in{' '}
        <strong className="text-slate-200">your own Google Drive</strong>.
      </span>
    </p>
  );
}
