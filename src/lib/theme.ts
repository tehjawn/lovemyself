"use client";

import { flushSync } from "react-dom";

export type ThemeMood = "fire" | "water" | "earth" | "air";
export type ThemePolarity = "light" | "dark";
export type ThemeId =
  | "sunlight"
  | "starlight"
  | "rapids"
  | "rain"
  | "meadow"
  | "moss"
  | "aether"
  | "zephyr";

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortName: string;
  mood: ThemeMood;
  moodLabel: string;
  feel: string;
  polarity: ThemePolarity;
  tagline: string;
  /** Primary background hex (used for PWA meta theme-color) */
  themeColor: string;
  /** Three overlapping preview swatch hexes [canvas, primaryAccent, secondaryAccent] */
  swatches: [string, string, string];
  swatchSidebar: string;
  swatchAccent: string;
  swatchInk: string;
}

export const THEME_STORAGE_KEY = "lovemyself_theme_id_v1";
export const LEGACY_THEME_STORAGE_KEY = "mirror_theme";
export const THEME_CHANGE_EVENT = "lovemyself:theme-change";
export const DEFAULT_THEME_ID: ThemeId = "starlight";

export const THEME_OPTIONS: ThemeMeta[] = [
  {
    id: "sunlight",
    name: "Sunlight",
    shortName: "Sunlight",
    mood: "fire",
    moodLabel: "Fire",
    feel: "Warm",
    polarity: "light",
    tagline: "Warm sunlit linen, honeyed paper, and eucalyptus sage.",
    themeColor: "#f6f1e8",
    swatches: ["#f6f1e8", "#b88446", "#6c8064"],
    swatchSidebar: "#ede6da",
    swatchAccent: "#6c8064",
    swatchInk: "#2c2620",
  },
  {
    id: "starlight",
    name: "Starlight",
    shortName: "Starlight",
    mood: "fire",
    moodLabel: "Fire",
    feel: "Warm",
    polarity: "dark",
    tagline: "Cozy umber night, warm ember glow, and soft sage.",
    themeColor: "#171513",
    swatches: ["#171513", "#ddbb88", "#99a78d"],
    swatchSidebar: "#1c1916",
    swatchAccent: "#99a78d",
    swatchInk: "#efe8dc",
  },
  {
    id: "rapids",
    name: "Rapids",
    shortName: "Rapids",
    mood: "water",
    moodLabel: "Water",
    feel: "Cool",
    polarity: "light",
    tagline: "Crisp spring-water mist, cool river slate, and sea-glass teal.",
    themeColor: "#e7eff4",
    swatches: ["#e7eff4", "#3e767b", "#5c7e96"],
    swatchSidebar: "#dce7ef",
    swatchAccent: "#3e767b",
    swatchInk: "#182733",
  },
  {
    id: "rain",
    name: "Rain",
    shortName: "Rain",
    mood: "water",
    moodLabel: "Water",
    feel: "Cool",
    polarity: "dark",
    tagline: "Quiet night-rain indigo, cool glass reflection, and seafoam.",
    themeColor: "#111923",
    swatches: ["#111923", "#88beb6", "#7ea0b8"],
    swatchSidebar: "#16212f",
    swatchAccent: "#88beb6",
    swatchInk: "#e9f1f7",
  },
  {
    id: "meadow",
    name: "Meadow",
    shortName: "Meadow",
    mood: "earth",
    moodLabel: "Earth",
    feel: "Botanical",
    polarity: "light",
    tagline: "Fresh meadow linen, fine organic grain, and lush fern green.",
    themeColor: "#edf2ea",
    swatches: ["#edf2ea", "#3f6f4a", "#7a9166"],
    swatchSidebar: "#e2eadc",
    swatchAccent: "#3f6f4a",
    swatchInk: "#1d291f",
  },
  {
    id: "moss",
    name: "Moss",
    shortName: "Moss",
    mood: "earth",
    moodLabel: "Earth",
    feel: "Botanical",
    polarity: "dark",
    tagline: "Deep forest moss, subtle woodland grain, and calm eucalyptus.",
    themeColor: "#111813",
    swatches: ["#111813", "#82b889", "#a9bf8e"],
    swatchSidebar: "#162019",
    swatchAccent: "#82b889",
    swatchInk: "#ebf2ec",
  },
  {
    id: "aether",
    name: "Aether",
    shortName: "Aether",
    mood: "air",
    moodLabel: "Air",
    feel: "Monochrome",
    polarity: "light",
    tagline: "Crisp high-contrast white & ink (WCAG AAA) - zero glows, pure clarity.",
    themeColor: "#ffffff",
    swatches: ["#ffffff", "#141414", "#767676"],
    swatchSidebar: "#f4f4f2",
    swatchAccent: "#141414",
    swatchInk: "#0c0c0b",
  },
  {
    id: "zephyr",
    name: "Zephyr",
    shortName: "Zephyr",
    mood: "air",
    moodLabel: "Air",
    feel: "Monochrome",
    polarity: "dark",
    tagline: "Crisp high-contrast black & white (WCAG AAA) - zero ornament, maximum focus.",
    themeColor: "#080808",
    swatches: ["#080808", "#f5f5f3", "#8a8a86"],
    swatchSidebar: "#111111",
    swatchAccent: "#f5f5f3",
    swatchInk: "#ffffff",
  },
];

export interface ThemeGroup {
  mood: ThemeMood;
  label: string;
  feel: string;
  description: string;
  light: ThemeMeta;
  dark: ThemeMeta;
}

export const THEME_GROUPS: ThemeGroup[] = [
  {
    mood: "fire",
    label: "Fire",
    feel: "Warm",
    description: "Sunlight & Starlight - warm linen and cozy ember glow",
    light: THEME_OPTIONS[0],
    dark: THEME_OPTIONS[1],
  },
  {
    mood: "water",
    label: "Water",
    feel: "Cool",
    description: "Rapids & Rain - crisp aquatic mist and cool slate calm",
    light: THEME_OPTIONS[2],
    dark: THEME_OPTIONS[3],
  },
  {
    mood: "earth",
    label: "Earth",
    feel: "Botanical",
    description: "Meadow & Moss - soft woodland greens with fine organic grain",
    light: THEME_OPTIONS[4],
    dark: THEME_OPTIONS[5],
  },
  {
    mood: "air",
    label: "Air",
    feel: "Monochrome",
    description: "Aether & Zephyr - weightless high-contrast monochrome (WCAG AAA)",
    light: THEME_OPTIONS[6],
    dark: THEME_OPTIONS[7],
  },
];

const THEME_MAP = new Map<ThemeId, ThemeMeta>(THEME_OPTIONS.map((t) => [t.id, t]));

const LEGACY_THEME_MIGRATION: Record<string, ThemeId> = {
  "sunlit-linen": "sunlight",
  candlelight: "starlight",
  "break-of-dawn": "rapids",
  "living-dusk": "rain",
  "minimal-light": "aether",
  "minimal-dark": "zephyr",
  "high-contrast": "zephyr",
  marble: "meadow",
  obsidian: "moss",
  nimbus: "aether",
  gale: "zephyr",
  light: "sunlight",
  dark: "starlight",
};

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEME_MAP.get(id) ?? THEME_OPTIONS[1];
}

export function getThemeIdForMoodAndPolarity(
  mood: ThemeMood,
  polarity: ThemePolarity
): ThemeId {
  const group = THEME_GROUPS.find((g) => g.mood === mood) ?? THEME_GROUPS[0];
  return polarity === "light" ? group.light.id : group.dark.id;
}

export function resolveThemeId(raw: string | null | undefined): ThemeId | null {
  if (!raw) return null;
  if (THEME_MAP.has(raw as ThemeId)) return raw as ThemeId;
  if (raw in LEGACY_THEME_MIGRATION) return LEGACY_THEME_MIGRATION[raw];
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
  return getThemeIdForMoodAndPolarity(
    meta.mood,
    meta.polarity === "dark" ? "light" : "dark"
  );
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
let activeViewTransition: { skipTransition?: () => void } | null = null;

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
    startViewTransition?: (cb: () => void) => {
      finished: Promise<void>;
      skipTransition?: () => void;
    };
  };

  if (typeof docWithVT.startViewTransition === "function") {
    // If the user taps another theme option mid-transition (e.g. Dark -> Fire),
    // cancel the in-flight snapshot and apply immediately so rapid clicks never drop.
    if (activeViewTransition) {
      try {
        activeViewTransition.skipTransition?.();
      } catch {
        // ignore
      }
      activeViewTransition = null;
      document.documentElement.removeAttribute("data-theme-transition");
      commit();
      return meta;
    }

    const dir = meta.polarity === "light" ? "to-light" : "to-dark";
    document.documentElement.setAttribute("data-theme-transition", dir);
    try {
      const vt = docWithVT.startViewTransition(() => {
        commit();
      });
      activeViewTransition = vt;
      vt.finished
        .catch(() => {})
        .finally(() => {
          if (activeViewTransition === vt) {
            activeViewTransition = null;
          }
          if (document.documentElement.getAttribute("data-theme-transition") === dir) {
            document.documentElement.removeAttribute("data-theme-transition");
          }
        });
      return meta;
    } catch {
      activeViewTransition = null;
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
