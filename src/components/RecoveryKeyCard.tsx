import { AlertTriangle, Check, Copy, Download, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';

interface RecoveryKeyCardProps {
  masterKey: string;
  userEmail?: string;
}

/**
 * Displays the Master Encryption Key with backup actions (Copy, Download .txt, QR Code)
 * and the mandatory Google-account separation warning.
 */
export function RecoveryKeyCard({ masterKey, userEmail }: RecoveryKeyCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(masterKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const content = [
      'PassPocket — Master Encryption Key Recovery File',
      '=============================================',
      `Account: ${userEmail || 'Unknown'}`,
      `Created: ${new Date().toISOString()}`,
      '',
      'MASTER KEY:',
      masterKey,
      '',
      'CRITICAL SECURITY WARNING:',
      'Do NOT store this file in Google Drive, Google Keep, or Gmail on the same Google account.',
      'If someone compromises that Google account, they would have BOTH your encrypted vault and this key.',
      'Store this offline (printed paper, USB drive, or a separate secure location).',
      'PassPocket cannot recover your vault if you lose this key.',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'keyjar-recovery.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5">
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
        <div className="mb-1 flex items-center gap-2 font-semibold text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Critical Storage Warning</span>
        </div>
        Do <strong>NOT</strong> save your Master Key inside Google Keep, Google Drive, or Gmail if
        they use the same Google account as your PassPocket vault. If that Google account is
        compromised, an attacker would get both your locked vault and your key. Store it offline
        (printed paper / separate secure place).
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
          Your Master Encryption Key
        </label>
        <div className="break-all rounded-xl border border-sky-500/30 bg-slate-950 p-3 font-mono text-sm text-sky-300">
          {masterKey}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied' : 'Copy Key'}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
        >
          <Download className="h-4 w-4" />
          Download .txt
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
        >
          <Printer className="h-4 w-4" />
          Print Card
        </button>
      </div>

      <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-800 bg-white p-4 text-slate-900">
        <QRCodeSVG value={masterKey} size={148} level="M" />
        <p className="text-center text-[11px] font-medium text-slate-600">
          Scan on a new device instead of typing 50 characters
        </p>
      </div>
    </div>
  );
}
