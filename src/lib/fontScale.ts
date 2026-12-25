"use client";

export type FontScaleId = "sm" | "md" | "lg" | "xl";

export const FONT_SCALE_STORAGE_KEY = "mirror_font_scale_v1";
export const DEFAULT_FONT_SCALE: FontScaleId = "lg";

export interface FontScaleOption {
  id: FontScaleId;
  label: string;
  tag?: string;
  description: string;
  samplePx: number;
}

export const FONT_SCALE_OPTIONS: FontScaleOption[] = [
  {
    id: "sm",
    label: "Small",
    description: "Compact view",
    samplePx: 14,
  },
  {
    id: "md",
    label: "Medium",
    description: "Balanced standard",
    samplePx: 16,
  },
  {
    id: "lg",
    label: "Large",
    tag: "Default",
    description: "Easy on the eyes",
    samplePx: 18,
  },
  {
    id: "xl",
    label: "Extra Large",
    description: "Generous comfort",
    samplePx: 20,
  },
];

const VALID_SCALES = new Set<FontScaleId>(["sm", "md", "lg", "xl"]);

export function getFontScale(): FontScaleId {
  if (typeof window === "undefined") return DEFAULT_FONT_SCALE;
  try {
    const attr = document.documentElement.getAttribute("data-font-scale") as FontScaleId | null;
    if (attr && VALID_SCALES.has(attr)) return attr;
    const saved = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY) as FontScaleId | null;
    if (saved && VALID_SCALES.has(saved)) return saved;
  } catch {
    // ignore
  }
  return DEFAULT_FONT_SCALE;
}

export function setFontScale(scale: FontScaleId) {
  if (typeof window === "undefined" || !VALID_SCALES.has(scale)) return;
  document.documentElement.setAttribute("data-font-scale", scale);
  try {
    window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, scale);
  } catch {
    // ignore
  }
}
