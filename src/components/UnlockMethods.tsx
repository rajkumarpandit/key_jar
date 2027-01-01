import { Fingerprint, Grid3x3, KeyRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  getQuickUnlockMethods,
  type QuickUnlockMethods,
  type WrappedKeyRecord,
} from '../services/localDb.ts';

type Method = 'biometric' | 'pin' | 'key';

interface UnlockMethodsProps {
  uid: string | undefined;
  busy: boolean;
  action: 'Unlock' | 'Verify';
  onBiometric: (record: WrappedKeyRecord) => void;
  onPin: (record: WrappedKeyRecord, pin: string) => void;
  onMasterKey: (key: string) => void;
  onMethodChange: () => void;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-sky-500 focus:outline-none';
const BUTTON_CLASS =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50';

/** Offers every unlock method set up on this device; the Master Key is always available. */
export function UnlockMethods({
  uid,
  busy,
  action,
  onBiometric,
  onPin,
  onMasterKey,
  onMethodChange,
}: UnlockMethodsProps) {
  const [methods, setMethods] = useState<QuickUnlockMethods | null>(null);
  const [selected, setSelected] = useState<Method | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [keyInput, setKeyInput] = useState('');

  useEffect(() => {
    if (!uid) return;
    getQuickUnlockMethods(uid)
      .then(setMethods)
      .catch(() => setMethods({}));
  }, [uid]);

  if (!methods) return null;

  const biometric = methods['webauthn-prf'];
  const pin = methods['device-pin'];
  const options = [
    ...(biometric ? [{ id: 'biometric' as const, label: 'Biometric', icon: Fingerprint }] : []),
    ...(pin ? [{ id: 'pin' as const, label: 'PIN', icon: Grid3x3 }] : []),
    { id: 'key' as const, label: 'Master Key', icon: KeyRound },
  ];
  const active = selected ?? options[0].id;

  const handlePin = (e: FormEvent) => {
    e.preventDefault();
    if (pin) onPin(pin, pinInput);
  };

  const handleKey = (e: FormEvent) => {
    e.preventDefault();
    onMasterKey(keyInput);
  };

  return (
    <div className="space-y-4">
      {options.length > 1 && (
        <div
          role="group"
          aria-label={`${action} method`}
          className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl border border-slate-800 bg-slate-950/70 p-1"
        >
          {options.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={active === id}
              onClick={() => {
                setSelected(id);
                onMethodChange();
              }}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-xs font-medium transition ${
                active === id
                  ? 'bg-slate-800 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-5 w-5" />
              {label}
            </button>
          ))}
        </div>
      )}

      {active === 'biometric' && biometric && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onBiometric(biometric)}
          className={BUTTON_CLASS}
        >
          <Fingerprint className="h-5 w-5" />
          {busy ? `${action}ing…` : `${action} with Face ID / Fingerprint`}
        </button>
      )}

      {active === 'pin' && (
        <form onSubmit={handlePin} className="space-y-3">
          <label className="block text-xs font-medium text-slate-300">
            Enter Device PIN
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="••••"
              className={`mt-2 ${INPUT_CLASS}`}
              autoFocus
            />
          </label>
          <button type="submit" disabled={busy || !pinInput} className={BUTTON_CLASS}>
            {busy ? `${action}ing…` : `${action} with PIN`}
          </button>
        </form>
      )}

      {active === 'key' && (
        <form onSubmit={handleKey} className="space-y-3">
          <label className="block text-xs font-medium text-slate-300">
            Paste Master Key (<span className="font-mono">kjar_...</span>)
            <input
              type="password"
              autoComplete="off"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="kjar_..."
              className={`mt-2 font-mono ${INPUT_CLASS}`}
              autoFocus
            />
          </label>
          <button type="submit" disabled={busy || !keyInput.trim()} className={BUTTON_CLASS}>
            <KeyRound className="h-4 w-4" />
            {busy ? `${action}ing…` : `${action} with Master Key`}
          </button>
        </form>
      )}
    </div>
  );
}
