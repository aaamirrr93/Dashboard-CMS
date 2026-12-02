"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

let cached: number | null = null;

function getClientSnapshot(): number {
  if (cached === null) cached = Date.now();
  return cached;
}

function getServerSnapshot(): null {
  return null;
}

/**
 * Current time for relative labels. Returns `null` during prerender and the
 * first client render so both produce the same absolute date, then a cached
 * timestamp after hydration. This keeps `Date.now()` out of prerendering,
 * which Next's cacheComponents rejects.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
