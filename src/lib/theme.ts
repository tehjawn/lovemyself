"use client";

import { flushSync } from "react-dom";

export type ThemeMood = "paper" | "horizon" | "minimal";
export type ThemePolarity = "light" | "dark";
export type ThemeId =
  | "sunlit-linen"
  | "candlelight"
  | "break-of-dawn"
  | "living-dusk"
  | "minimal-light"
  | "minimal-dark"
  | "high-contrast";

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortName: string;
  mood: ThemeMood;
  moodLabel: string;
  polarity: ThemePolarity;
  tagline: string;
  /** Primary background hex (used for swatch + PWA meta theme-color) */
  themeColor: string;
  swatchSidebar: string;
  swatchAccent: string;
  swatchInk: string;
}

export const THEME_STORAGE_KEY = "lovemyself_theme_id_v1";
export const LEGACY_THEME_STORAGE_KEY = "mirror_theme";
export const THEME_CHANGE_EVENT = "lovemyself:theme-change";
export const DEFAULT_THEME_ID: ThemeId = "candlelight";

export const THEME_OPTIONS: ThemeMeta[] = [
  {
    id: "sunlit-linen",
    name: "Sunlit Linen",
    shortName: "Sunlit Linen",
    mood: "paper",
    moodLabel: "Paper",
    polarity: "light",
    tagline: "Warm cotton paper, eucalyptus sage, gentle morning light.",
    themeColor: "#f6f1e8",
    swatchSidebar: "#ede6da",
    swatchAccent: "#6c8064",
    swatchInk: "#2c2620",
  },
  {
    id: "candlelight",
    name: "Candlelight",
    shortName: "Candlelight",
    mood: "paper",
    moodLabel: "Paper",
    polarity: "dark",
    tagline: "Cozy umber study, warm lamp glow, soft sage.",
    themeColor: "#171513",
    swatchSidebar: "#1c1916",
    swatchAccent: "#99a78d",
    swatchInk: "#efe8dc",
  },
  {
    id: "break-of-dawn",
    name: "Break of Dawn",
    shortName: "Break of Dawn",
    mood: "horizon",
    moodLabel: "Horizon",
    polarity: "light",
    tagline: "Morning sky mist, warm horizon wash, airy frosted glass.",
    themeColor: "#e7eff5",
    swatchSidebar: "#f4f7fa",
    swatchAccent: "#52827c",
    swatchInk: "#1e2a35",
  },
  {
    id: "living-dusk",
    name: "Living Dusk",
    shortName: "Living Dusk",
    mood: "horizon",
    moodLabel: "Horizon",
    polarity: "dark",
    tagline: "Velvety twilight indigo, dusk mist, smoked glass.",
    themeColor: "#141b26",
    swatchSidebar: "#1b2433",
    swatchAccent: "#9ec4b6",
    swatchInk: "#eef3f7",
  },
  {
    id: "minimal-light",
    name: "Minimal Light",
    shortName: "Minimal",
    mood: "minimal",
    moodLabel: "Minimal",
    polarity: "light",
    tagline: "Pure matte alabaster and ink - zero glows, pure stillness.",
    themeColor: "#f9f9f8",
    swatchSidebar: "#f2f2f0",
    swatchAccent: "#2c2c2a",
    swatchInk: "#171716",
  },
  {
    id: "minimal-dark",
    name: "Minimal Dark",
    shortName: "Minimal",
    mood: "minimal",
    moodLabel: "Minimal",
    polarity: "dark",
    tagline: "Matte charcoal and bone - zero ornament, quiet clarity.",
    themeColor: "#151514",
    swatchSidebar: "#1a1a19",
    swatchAccent: "#d4d1ca",
    swatchInk: "#eceae5",
  },
  {
    id: "high-contrast",
    name: "High Contrast",
    shortName: "High Contrast",
    mood: "minimal",
    moodLabel: "Accessibility",
    polarity: "dark",
    tagline: "WCAG AAA crisp contrast, solid borders, unmistakable focus rings.",
    themeColor: "#000000",
    swatchSidebar: "#0a0a0a",
    swatchAccent: "#7ce8a6",
    swatchInk: "#ffffff",
  },
];

export const THEME_GROUPS: Array<{
  mood: ThemeMood;
  label: string;
  description: string;
  light: ThemeMeta;
  dark: ThemeMeta;
}> = [
  {
    mood: "paper",
    label: "Paper",
    description: "Warm tactile paper & candlelit umber",
    light: THEME_OPTIONS[0],
    dark: THEME_OPTIONS[1],
  },
  {
    mood: "horizon",
    label: "Horizon",
    description: "Soft sky mist & airy frosted glass",
    light: THEME_OPTIONS[2],
    dark: THEME_OPTIONS[3],
  },
  {
    mood: "minimal",
    label: "Minimal",
    description: "Matte monochrome stillness",
    light: THEME_OPTIONS[4],
    dark: THEME_OPTIONS[5],
  },
];

const THEME_MAP = new Map<ThemeId, ThemeMeta>(THEME_OPTIONS.map((t) => [t.id, t]));

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEME_MAP.get(id) ?? THEME_OPTIONS[1];
}

export function resolveThemeId(raw: string | null | undefined): ThemeId | null {
  if (!raw) return null;
  if (THEME_MAP.has(raw as ThemeId)) return raw as ThemeId;
  if (raw === "light") return "sunlit-linen";
  if (raw === "dark") return "candlelight";
  return null;
}

export function readStoredThemeId(): ThemeId {
  if (typeof window === "undefined") return DEFAULT_THEME_ID;
  try {
    const direct = resolveThemeId(window.localStorage.getItem(THEME_STORAGE_KEY));
    if (direct) return direct;
    const legacy = resolveThemeId(window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY));
    if (legacy) return legacy;
  } catch {
    // ignore
  }
  return DEFAULT_THEME_ID;
}

export function readDomThemeId(): ThemeId {
  if (typeof document === "undefined") return DEFAULT_THEME_ID;
  const fromAttr = resolveThemeId(
    document.documentElement.getAttribute("data-theme-id")
  );
  if (fromAttr) return fromAttr;
  return readStoredThemeId();
}

export function getOppositePolarityTheme(currentId: ThemeId): ThemeId {
  const meta = getThemeMeta(currentId);
  const group = THEME_GROUPS.find((g) => g.mood === meta.mood) ?? THEME_GROUPS[0];
  return meta.polarity === "dark" ? group.light.id : group.dark.id;
}

export function syncPwaThemeColorForTheme(meta: ThemeMeta): void {
  if (typeof document === "undefined") return;
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length > 0) {
    metas.forEach((m) => m.setAttribute("content", meta.themeColor));
  } else {
    const el = document.createElement("meta");
    el.name = "theme-color";
    el.content = meta.themeColor;
    document.head.appendChild(el);
  }
}

let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Applies a theme smoothly across the whole document (using View Transitions when
 * available, or a gentle CSS crossfade fallback) and persists to localStorage.
 */
export function applyThemeId(
  nextId: ThemeId,
  options?: { animate?: boolean; onCommit?: (meta: ThemeMeta) => void }
): ThemeMeta {
  const meta = getThemeMeta(nextId);
  const shouldAnimate = options?.animate !== false;

  const commit = () => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", meta.polarity);
      document.documentElement.setAttribute("data-mood", meta.mood);
      document.documentElement.setAttribute("data-theme-id", meta.id);
      syncPwaThemeColorForTheme(meta);
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, meta.id);
      window.localStorage.setItem(LEGACY_THEME_STORAGE_KEY, meta.polarity);
    } catch {
      // ignore
    }
    if (options?.onCommit) {
      flushSync(() => {
        options.onCommit?.(meta);
      });
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent<ThemeMeta>(THEME_CHANGE_EVENT, { detail: meta })
      );
    }
  };

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!shouldAnimate || typeof document === "undefined" || prefersReducedMotion) {
    commit();
    return meta;
  }

  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };

  if (typeof docWithVT.startViewTransition === "function") {
    const dir = meta.polarity === "light" ? "to-light" : "to-dark";
    document.documentElement.setAttribute("data-theme-transition", dir);
    try {
      const vt = docWithVT.startViewTransition(() => {
        commit();
      });
      vt.finished
        .catch(() => {})
        .finally(() => {
          if (document.documentElement.getAttribute("data-theme-transition") === dir) {
            document.documentElement.removeAttribute("data-theme-transition");
          }
        });
      return meta;
    } catch {
      document.documentElement.removeAttribute("data-theme-transition");
    }
  }

  if (fallbackTimer) clearTimeout(fallbackTimer);
  document.documentElement.setAttribute("data-theme-fallback", "true");
  commit();
  fallbackTimer = setTimeout(() => {
    fallbackTimer = null;
    document.documentElement.removeAttribute("data-theme-fallback");
  }, 560);

  return meta;
}

export function subscribeThemeChange(
  listener: (meta: ThemeMeta) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<ThemeMeta>;
    if (custom.detail?.id) listener(custom.detail);
  };
  window.addEventListener(THEME_CHANGE_EVENT, handler);
  return () => window.removeEventListener(THEME_CHANGE_EVENT, handler);
}
