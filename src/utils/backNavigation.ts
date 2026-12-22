import { useLayoutEffect, useRef } from 'react';

interface BackHistoryState {
  __dndBackSession?: string;
  __dndBackDepth?: number;
  [key: string]: unknown;
}

interface BackEntry {
  id: number;
  priority: number;
  order: number;
  handler: () => void;
}

const SESSION_ID = `dnd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const entries = new Map<number, BackEntry>();
let nextId = 1;
let nextOrder = 1;
let initialized = false;
let currentHistoryDepth = 0;
let syncScheduled = false;
let programmaticTargetDepth: number | null = null;
let programmaticTimeout: number | null = null;
let popFallbackTimeout: number | null = null;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.history !== 'undefined';
}

function clearProgrammaticLock() {
  programmaticTargetDepth = null;
  if (programmaticTimeout !== null) {
    window.clearTimeout(programmaticTimeout);
    programmaticTimeout = null;
  }
}

function syncHistory() {
  syncScheduled = false;
  if (!isBrowser()) return;
  if (programmaticTargetDepth !== null) {
    // Wait for our own in-flight history.go(-n) popstate before adjusting further
    return;
  }

  const targetDepth = entries.size;
  if (targetDepth > currentHistoryDepth) {
    while (currentHistoryDepth < targetDepth) {
      currentHistoryDepth += 1;
      try {
        window.history.pushState(
          {
            __dndBackSession: SESSION_ID,
            __dndBackDepth: currentHistoryDepth,
          } satisfies BackHistoryState,
          '',
          window.location.href
        );
      } catch {
        break;
      }
    }
  } else if (targetDepth < currentHistoryDepth) {
    const delta = targetDepth - currentHistoryDepth; // negative integer
    programmaticTargetDepth = targetDepth;
    if (programmaticTimeout !== null) {
      window.clearTimeout(programmaticTimeout);
    }
    programmaticTimeout = window.setTimeout(() => {
      programmaticTimeout = null;
      if (programmaticTargetDepth !== null) {
        currentHistoryDepth = programmaticTargetDepth;
        programmaticTargetDepth = null;
        scheduleSync();
      }
    }, 300);
    window.history.go(delta);
  }
}

function scheduleSync() {
  if (!isBrowser() || syncScheduled) return;
  syncScheduled = true;
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(syncHistory);
  } else {
    Promise.resolve().then(syncHistory);
  }
}

function handlePopState(event: PopStateEvent) {
  const state = (event.state || {}) as BackHistoryState;
  const newDepth =
    state.__dndBackSession === SESSION_ID && typeof state.__dndBackDepth === 'number'
      ? Math.max(0, state.__dndBackDepth)
      : 0;

  // Ignore popstate triggered by our own programmatic history.go(-n)
  if (programmaticTargetDepth !== null) {
    const expected = programmaticTargetDepth;
    clearProgrammaticLock();
    currentHistoryDepth = newDepth;
    if (entries.size !== currentHistoryDepth || newDepth !== expected) {
      scheduleSync();
    }
    return;
  }

  const prevDepth = currentHistoryDepth;
  currentHistoryDepth = newDepth;

  // Browser Forward press (depth moved upward) — re-align to actual React state
  if (newDepth >= prevDepth) {
    scheduleSync();
    return;
  }

  // Real hardware / browser Back button press: invoke topmost active layer
  if (entries.size === 0) return;

  let top: BackEntry | null = null;
  for (const entry of entries.values()) {
    if (
      !top ||
      entry.priority > top.priority ||
      (entry.priority === top.priority && entry.order > top.order)
    ) {
      top = entry;
    }
  }

  if (top) {
    top.handler();

    // Gentle safety sync after React commits, in case the handler intentionally blocked closing
    if (popFallbackTimeout !== null) {
      window.clearTimeout(popFallbackTimeout);
    }
    popFallbackTimeout = window.setTimeout(() => {
      popFallbackTimeout = null;
      if (entries.size !== currentHistoryDepth) {
        scheduleSync();
      }
    }, 180);
  }
}

function ensureInitialized() {
  if (initialized || !isBrowser()) return;
  initialized = true;
  currentHistoryDepth = 0;

  try {
    const existing =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};
    window.history.replaceState(
      {
        ...existing,
        __dndBackSession: SESSION_ID,
        __dndBackDepth: 0,
      } satisfies BackHistoryState,
      '',
      window.location.href
    );
  } catch {
    // Ignore history API restrictions in unusual webviews
  }

  window.addEventListener('popstate', handlePopState);
}

/**
 * Registers an active screen, sub-view, or modal with the browser/phone Back button.
 * Higher `priority` closes first (e.g. 50 = top modal, 40 = detail modal, 30 = primary modal,
 * 20 = in-screen subview/tab, 10-18 = top-level app view).
 */
export function useBackHandler(active: boolean, onBack: () => void, priority = 10) {
  const handlerRef = useRef(onBack);
  handlerRef.current = onBack;

  useLayoutEffect(() => {
    if (!active || !isBrowser()) return;
    ensureInitialized();

    const id = nextId++;
    const order = nextOrder++;
    entries.set(id, {
      id,
      priority,
      order,
      handler: () => handlerRef.current(),
    });
    scheduleSync();

    return () => {
      entries.delete(id);
      scheduleSync();
    };
  }, [active, priority]);
}
