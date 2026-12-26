import type { EpiphanyThemeId } from "@/types/mirror";

export interface EpiphanyThemeMeta {
  id: EpiphanyThemeId;
  label: string;
  shortLabel: string;
  toneClass: string;
}

export const EPIPHANY_THEMES: EpiphanyThemeMeta[] = [
  {
    id: "perspective",
    label: "Perspective",
    shortLabel: "Perspective",
    toneClass: "bg-emerald-500/12 text-emerald-200 border-emerald-400/25",
  },
  {
    id: "self_compassion",
    label: "Self-Compassion",
    shortLabel: "Self-Compassion",
    toneClass: "bg-amber-500/12 text-amber-200 border-amber-400/25",
  },
  {
    id: "boundaries",
    label: "Boundaries",
    shortLabel: "Boundaries",
    toneClass: "bg-cyan-500/12 text-cyan-200 border-cyan-400/25",
  },
  {
    id: "love_repair",
    label: "Love & Repair",
    shortLabel: "Love & Repair",
    toneClass: "bg-rose-500/12 text-rose-200 border-rose-400/25",
  },
  {
    id: "letting_go",
    label: "Letting Go",
    shortLabel: "Letting Go",
    toneClass: "bg-violet-500/12 text-violet-200 border-violet-400/25",
  },
  {
    id: "courage",
    label: "Courage",
    shortLabel: "Courage",
    toneClass: "bg-amber-500/12 text-amber-200 border-amber-400/25",
  },
  {
    id: "presence",
    label: "Presence",
    shortLabel: "Presence",
    toneClass: "bg-emerald-500/12 text-emerald-200 border-emerald-400/25",
  },
  {
    id: "growth",
    label: "Growth",
    shortLabel: "Growth",
    toneClass: "bg-indigo-500/12 text-indigo-200 border-indigo-400/25",
  },
];

export const VALID_EPIPHANY_THEMES = new Set<EpiphanyThemeId>(
  EPIPHANY_THEMES.map((t) => t.id)
);

const THEME_META_MAP = new Map<EpiphanyThemeId, EpiphanyThemeMeta>(
  EPIPHANY_THEMES.map((t) => [t.id, t])
);

export function getThemeMeta(theme: EpiphanyThemeId): EpiphanyThemeMeta {
  return THEME_META_MAP.get(theme) ?? EPIPHANY_THEMES[0];
}

export interface LibraryEpiphany {
  id: string;
  theme: EpiphanyThemeId;
  insight: string;
  author: string;
  era: string;
  whyItLands: string;
  starter?: boolean;
}

export interface EpiphanyLibraryState {
  unlockedIds: string[];
  lastDailyTurnDate: string | null;
  browseAll: boolean;
}

export interface EpiphanyActivityCounts {
  checkIns: number;
  wins: number;
  practice: number;
  assessments: number;
  personalEpiphanies: number;
}
