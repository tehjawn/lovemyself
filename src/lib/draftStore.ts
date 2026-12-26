"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const DRAFT_PREFIX = "lovemyself_draft_v1:";
const MAX_DRAFT_AGE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export interface StoredDraft<T> {
  data: T;
  updatedAt: string;
}

function storageKey(key: string): string {
  return `${DRAFT_PREFIX}${key}`;
}

export function readDraft<T>(key: string): StoredDraft<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft<T>>;
    if (!parsed || parsed.data === undefined || typeof parsed.updatedAt !== "string") {
      return null;
    }
    const age = Date.now() - new Date(parsed.updatedAt).getTime();
    if (Number.isFinite(age) && age > MAX_DRAFT_AGE_MS) {
      window.localStorage.removeItem(storageKey(key));
      return null;
    }
    return { data: parsed.data, updatedAt: parsed.updatedAt };
  } catch {
    return null;
  }
}

export function writeDraft<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    const payload: StoredDraft<T> = {
      data,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(storageKey(key), JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function clearDraft(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey(key));
  } catch {
    // ignore
  }
}

export function countSavedDrafts(): number {
  if (typeof window === "undefined") return 0;
  try {
    let count = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(DRAFT_PREFIX)) count++;
    }
    return count;
  } catch {
    return 0;
  }
}

export function formatDraftAge(iso: string | null): string {
  if (!iso) return "";
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

/**
 * Automatically persists an in-progress draft to localStorage with gentle debouncing
 * plus synchronous flush on pagehide/visibilitychange so abrupt reloads or server restarts
 * never lose user writing or quiz progress.
 */
export function useAutoDraft<T>(
  key: string,
  value: T,
  options: {
    isEmpty: (val: T) => boolean;
    enabled?: boolean;
    debounceMs?: number;
  }
) {
  const { isEmpty, enabled = true, debounceMs = 220 } = options;
  const [hydrated, setHydrated] = useState(false);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);
  const latestRef = useRef(value);
  const isEmptyRef = useRef(isEmpty);
  const enabledRef = useRef(enabled);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  latestRef.current = value;
  isEmptyRef.current = isEmpty;
  enabledRef.current = enabled;

  const flushNow = useCallback(() => {
    if (!enabledRef.current) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (isEmptyRef.current(latestRef.current)) {
      clearDraft(key);
    } else {
      writeDraft(key, latestRef.current);
    }
  }, [key]);

  // Flush synchronously if user refreshes, closes tab, or backgrounds app
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPageHide = () => flushNow();
    const onVisChange = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisChange);
      flushNow();
    };
  }, [flushNow]);

  // Debounced auto-save after initial hydration completes
  useEffect(() => {
    if (!hydrated || !enabled) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (isEmptyRef.current(latestRef.current)) {
        clearDraft(key);
      } else {
        writeDraft(key, latestRef.current);
      }
    }, debounceMs);
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [key, value, hydrated, enabled, debounceMs]);

  const markHydrated = useCallback((restoredTimestamp?: string | null) => {
    if (restoredTimestamp) setRestoredAt(restoredTimestamp);
    setHydrated(true);
  }, []);

  const clearNow = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    clearDraft(key);
    setRestoredAt(null);
  }, [key]);

  const dismissRestored = useCallback(() => {
    setRestoredAt(null);
  }, []);

  return {
    hydrated,
    restoredAt,
    markHydrated,
    clearNow,
    dismissRestored,
    flushNow,
  };
}
