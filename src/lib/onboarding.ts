"use client";

export interface OnboardingState {
  introSeen: boolean;
  sidebarCollapsed: boolean;
}

const STORAGE_KEY = "lovemyself_onboarding_v1";

const DEFAULT_STATE: OnboardingState = {
  introSeen: false,
  sidebarCollapsed: false,
};

type Listener = (state: OnboardingState) => void;
const listeners = new Set<Listener>();

export function getOnboardingState(): OnboardingState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    return {
      introSeen: Boolean(parsed.introSeen),
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function updateOnboardingState(
  patch: Partial<OnboardingState>
): OnboardingState {
  const next: OnboardingState = {
    ...getOnboardingState(),
    ...patch,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  for (const fn of listeners) fn(next);
  return next;
}

export function subscribeOnboarding(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Triggers the gentle 4-step welcome tour modal from anywhere in the app. */
export function openWelcomeTour() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("lovemyself:open-welcome"));
  }
}
