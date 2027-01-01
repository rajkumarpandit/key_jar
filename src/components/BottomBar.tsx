import type { ReactNode } from 'react';
import { OWNER_NAME } from '../content/terms.ts';

export function BottomBar({ children }: { children?: ReactNode }) {
  return (
    <footer className="relative mt-auto border-t border-slate-800/80 bg-slate-950/80 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-5 gap-y-1 text-center text-xs text-slate-500">
        <span>
          © {new Date().getFullYear()} {OWNER_NAME}. All rights reserved.
        </span>
        {children}
      </div>
    </footer>
  );
}
