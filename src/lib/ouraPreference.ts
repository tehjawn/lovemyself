"use client";

const OURA_ENABLED_KEY = "lovemyself_oura_enabled_v1";
const OURA_EVENT = "lovemyself:oura-enabled-changed";

export function getOuraEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(OURA_ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setOuraEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OURA_ENABLED_KEY, enabled ? "1" : "0");
    window.dispatchEvent(new CustomEvent(OURA_EVENT, { detail: enabled }));
  } catch {
    // ignore storage errors
  }
}

export function subscribeOuraEnabled(
  callback: (enabled: boolean) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = () => callback(getOuraEnabled());
  const onStorage = (e: StorageEvent) => {
    if (e.key === OURA_ENABLED_KEY) callback(getOuraEnabled());
  };
  window.addEventListener(OURA_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(OURA_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}
