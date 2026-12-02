"use client";

import { useSyncExternalStore } from "react";

const REFRESH_INTERVAL = 60_000;

const listeners = new Set<() => void>();
let cached: number | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

function read(): number | null {
  return cached;
}

function refresh() {
  cached = Date.now();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Start (or restart) the clock after hydration. The first client render and
  // the server both use `getServerSnapshot` (null), so the markup agrees.
  cached = Date.now();
  if (timer === null) {
    timer = setInterval(refresh, REFRESH_INTERVAL);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getServerSnapshot(): null {
  return null;
}

/**
 * Current time for relative labels.
 *
 * Returns `null` during prerender and the first client render (both show the
 * absolute date), then ticks about once a minute so labels stay fresh. Keeping
 * the clock in a module-level store means `Date.now()` never runs during
 * prerendering, which Next's cacheComponents rejects.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, read, getServerSnapshot);
}
