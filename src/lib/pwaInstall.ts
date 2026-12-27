"use client";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type PwaPlatform = "ios-safari" | "ios-other" | "android" | "desktop" | "unknown";

export interface PwaInstallState {
  isStandalone: boolean;
  canNativePrompt: boolean;
  platform: PwaPlatform;
  dismissedRecently: boolean;
  storagePersisted: boolean | null;
}

const DISMISS_KEY = "lovemyself_pwa_dismissed_at_v1";
const DISMISS_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

type Listener = (state: PwaInstallState) => void;
const listeners = new Set<Listener>();

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedBoot = false;
let storagePersistedState: boolean | null = null;

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia?.("(display-mode: standalone)")?.matches;
  const navStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone;
  return Boolean(mq || navStandalone);
}

function detectPlatform(): PwaPlatform {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIos) {
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return isSafari ? "ios-safari" : "ios-other";
  }
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

function isDismissedRecently(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const ts = Number(window.localStorage.getItem(DISMISS_KEY) || "0");
    return Number.isFinite(ts) && ts > 0 && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function getPwaInstallState(): PwaInstallState {
  return {
    isStandalone: detectStandalone(),
    canNativePrompt: Boolean(deferredPrompt),
    platform: detectPlatform(),
    dismissedRecently: isDismissedRecently(),
    storagePersisted: storagePersistedState,
  };
}

function emit() {
  const snap = getPwaInstallState();
  for (const fn of listeners) fn(snap);
}

export function subscribePwaInstallState(fn: Listener): () => void {
  listeners.add(fn);
  fn(getPwaInstallState());
  return () => listeners.delete(fn);
}

export function dismissPwaBanner(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // ignore
  }
  emit();
}

export async function triggerNativePwaInstall(): Promise<
  "accepted" | "dismissed" | "unavailable"
> {
  if (!deferredPrompt) return "unavailable";
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    emit();
    return choice.outcome;
  } catch {
    emit();
    return "unavailable";
  }
}

export function syncPwaThemeColor(theme: "dark" | "light"): void {
  if (typeof document === "undefined") return;
  const color = theme === "light" ? "#f5f1ea" : "#181614";
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length > 0) {
    metas.forEach((m) => m.setAttribute("content", color));
  } else {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = color;
    document.head.appendChild(meta);
  }
}

export function initPwaLifecycle(): () => void {
  if (typeof window === "undefined") return () => {};
  if (installedBoot) return () => {};
  installedBoot = true;

  const onBeforeInstall = (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  };

  const onAppInstalled = () => {
    deferredPrompt = null;
    emit();
  };

  const mq = window.matchMedia?.("(display-mode: standalone)");
  const onMqChange = () => emit();

  window.addEventListener("beforeinstallprompt", onBeforeInstall);
  window.addEventListener("appinstalled", onAppInstalled);
  mq?.addEventListener?.("change", onMqChange);

  // Quietly request persistent storage on standalone / mobile so browser eviction is avoided
  if (navigator.storage?.persisted) {
    navigator.storage
      .persisted()
      .then(async (already) => {
        if (already) {
          storagePersistedState = true;
          emit();
          return;
        }
        if (detectStandalone() && navigator.storage?.persist) {
          const granted = await navigator.storage.persist().catch(() => false);
          storagePersistedState = Boolean(granted);
          emit();
        }
      })
      .catch(() => {});
  }

  emit();

  return () => {
    installedBoot = false;
    window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    window.removeEventListener("appinstalled", onAppInstalled);
    mq?.removeEventListener?.("change", onMqChange);
  };
}
