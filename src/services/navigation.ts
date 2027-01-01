import { useEffect, useRef, useSyncExternalStore } from 'react';

/**
 * Minimal History API router plus a "back layer" stack, so the Android / browser
 * Back button closes the top-most screen, form or dialog instead of leaving the app.
 */

export type PublicPath = '/' | '/signin' | '/signup';

interface HistoryState {
  ppDepth?: number;
  fromLanding?: boolean;
}

interface BackLayer {
  dismiss: () => void;
}

const PATH_EVENT = 'pp:path';

let layers: BackLayer[] = [];
let traversing = false;
let unloading = false;
let leaveRequested = false;

function readState(): HistoryState {
  return (window.history.state as HistoryState | null) ?? {};
}

function emitPathChange(): void {
  window.dispatchEvent(new Event(PATH_EVENT));
}

// Brings the history stack in line with the number of open layers.
function reconcile(): void {
  if (traversing || unloading) return;

  const depth = readState().ppDepth ?? 0;
  if (depth > layers.length) {
    traversing = true;
    window.history.go(layers.length - depth);
    return;
  }
  for (let next = depth + 1; next <= layers.length; next++) {
    window.history.pushState({ ...readState(), ppDepth: next }, '');
  }

  if (leaveRequested && layers.length === 0) {
    leaveRequested = false;
    if (window.location.pathname === '/') return;
    if (readState().fromLanding) {
      traversing = true;
      window.history.back();
    } else {
      window.history.replaceState(null, '', '/');
      emitPathChange();
    }
  }
}

function scheduleReconcile(): void {
  queueMicrotask(reconcile);
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    traversing = false;
    const depth = readState().ppDepth ?? 0;
    while (layers.length > depth) {
      layers.pop()?.dismiss();
    }
    emitPathChange();
    scheduleReconcile();
  });
  window.addEventListener('pagehide', () => {
    unloading = true;
  });
  window.addEventListener('pageshow', () => {
    unloading = false;
    scheduleReconcile();
  });
}

/** While `active`, a Back press calls `dismiss` instead of navigating away. */
export function useBackLayer(active: boolean, dismiss: () => void): void {
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    if (!active) return;
    const layer: BackLayer = { dismiss: () => dismissRef.current() };
    layers.push(layer);
    scheduleReconcile();
    return () => {
      layers = layers.filter((l) => l !== layer);
      scheduleReconcile();
    };
  }, [active]);
}

function subscribePath(onChange: () => void): () => void {
  window.addEventListener(PATH_EVENT, onChange);
  return () => window.removeEventListener(PATH_EVENT, onChange);
}

export function usePath(): string {
  return useSyncExternalStore(subscribePath, () => window.location.pathname);
}

/** Moves between public pages. Sign in and Sign up replace each other, so Back returns to the landing page. */
export function navigate(path: PublicPath): void {
  const current = window.location.pathname;
  if (path === current) return;
  if (current === '/') {
    window.history.pushState({ fromLanding: true }, '', path);
  } else {
    window.history.replaceState(window.history.state, '', path);
  }
  emitPathChange();
}

export function goToLanding(): void {
  if (readState().fromLanding) {
    window.history.back();
    return;
  }
  window.history.replaceState(null, '', '/');
  emitPathChange();
}

/** Resets the URL to `/` after sign-in without leaving a stray history entry. */
export function leavePublicPath(): void {
  if (window.location.pathname === '/') return;
  leaveRequested = true;
  scheduleReconcile();
}
