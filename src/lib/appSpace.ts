"use client";

import { emitLocalMutation } from "@/lib/syncEvents";

import type { CouplesSpaceSummary } from "@/modules/couples/types";

export type AppSpace = "myself" | "ourselves";
export type PartnerSpeaker = "partner_a" | "partner_b" | "together";

export interface PersonalNames {
  myName: string;
  partnerName: string;
}

const SPACE_KEY = "lovemyself_active_space_v1";
const NAMES_KEY = "lovemyself_personal_names_v1";
const COUPLES_SPACE_ID_KEY = "loveourselves_active_space_id_v1";
const OURSELVES_HIDDEN_KEY = "loveourselves_hidden_v1";
const COUPLES_SPACES_CACHE_KEY = "loveourselves_spaces_cache_v1";

type SpaceListener = (space: AppSpace) => void;
type NamesListener = (names: PersonalNames) => void;
type CouplesSpaceIdListener = (spaceId: string) => void;
type HiddenListener = (hidden: boolean) => void;
type CouplesSpacesListener = (spaces: CouplesSpaceSummary[]) => void;

const spaceListeners = new Set<SpaceListener>();
const namesListeners = new Set<NamesListener>();
const couplesSpaceIdListeners = new Set<CouplesSpaceIdListener>();
const hiddenListeners = new Set<HiddenListener>();
const couplesSpacesListeners = new Set<CouplesSpacesListener>();

export function getActiveSpace(): AppSpace {
  if (typeof window === "undefined") return "myself";
  try {
    if (window.location.pathname.startsWith("/us")) return "ourselves";
    const saved = window.localStorage.getItem(SPACE_KEY);
    return saved === "ourselves" ? "ourselves" : "myself";
  } catch {
    return "myself";
  }
}

export function setActiveSpace(space: AppSpace) {
  if (typeof window === "undefined") return;
  document.documentElement.setAttribute("data-space", space);
  try {
    window.localStorage.setItem(SPACE_KEY, space);
  } catch {
    // ignore
  }
  for (const fn of spaceListeners) fn(space);
}

export function subscribeActiveSpace(fn: SpaceListener): () => void {
  spaceListeners.add(fn);
  return () => spaceListeners.delete(fn);
}

export function getPersonalNames(): PersonalNames {
  if (typeof window === "undefined") return { myName: "", partnerName: "" };
  try {
    const raw = window.localStorage.getItem(NAMES_KEY);
    if (!raw) return { myName: "", partnerName: "" };
    const parsed = JSON.parse(raw) as Partial<PersonalNames>;
    return {
      myName: typeof parsed.myName === "string" ? parsed.myName.trim() : "",
      partnerName: typeof parsed.partnerName === "string" ? parsed.partnerName.trim() : "",
    };
  } catch {
    return { myName: "", partnerName: "" };
  }
}

export function savePersonalNames(next: PersonalNames) {
  const cleaned: PersonalNames = {
    myName: next.myName.trim().slice(0, 32),
    partnerName: next.partnerName.trim().slice(0, 32),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(NAMES_KEY, JSON.stringify(cleaned));
    } catch {
      // ignore
    }
  }
  for (const fn of namesListeners) fn(cleaned);
  emitLocalMutation();
}

export function subscribePersonalNames(fn: NamesListener): () => void {
  namesListeners.add(fn);
  return () => namesListeners.delete(fn);
}

export function getActiveCouplesSpaceId(): string {
  if (typeof window === "undefined") return "default";
  try {
    return window.localStorage.getItem(COUPLES_SPACE_ID_KEY) || "default";
  } catch {
    return "default";
  }
}

export function setActiveCouplesSpaceId(spaceId: string) {
  const cleaned = spaceId.trim() || "default";
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(COUPLES_SPACE_ID_KEY, cleaned);
    } catch {
      // ignore
    }
  }
  for (const fn of couplesSpaceIdListeners) fn(cleaned);
}

export function subscribeActiveCouplesSpaceId(fn: CouplesSpaceIdListener): () => void {
  couplesSpaceIdListeners.add(fn);
  return () => couplesSpaceIdListeners.delete(fn);
}

export function isOurselvesHidden(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(OURSELVES_HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function setOurselvesHidden(hidden: boolean) {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(OURSELVES_HIDDEN_KEY, hidden ? "1" : "0");
    } catch {
      // ignore
    }
  }
  for (const fn of hiddenListeners) fn(hidden);
}

export function subscribeOurselvesHidden(fn: HiddenListener): () => void {
  hiddenListeners.add(fn);
  return () => hiddenListeners.delete(fn);
}

export function getCachedCouplesSpaces(): CouplesSpaceSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(COUPLES_SPACES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CouplesSpaceSummary[]) : [];
  } catch {
    return [];
  }
}

export function saveCachedCouplesSpaces(spaces: CouplesSpaceSummary[]) {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(COUPLES_SPACES_CACHE_KEY, JSON.stringify(spaces));
    } catch {
      // ignore
    }
  }
  for (const fn of couplesSpacesListeners) fn(spaces);
}

export function subscribeCouplesSpaces(fn: CouplesSpacesListener): () => void {
  couplesSpacesListeners.add(fn);
  return () => couplesSpacesListeners.delete(fn);
}

export function formatPairTitle(myName: string, partnerName: string): string {
  const me = myName.trim();
  const partner = partnerName.trim();
  if (me && partner) return `${me} & ${partner}`;
  if (partner) return `You & ${partner}`;
  if (me) return `${me} & Partner`;
  return "You & Partner";
}

export function formatPartnerLabels(names: PersonalNames) {
  const me = names.myName.trim() || "Partner A";
  const partner = names.partnerName.trim() || "Partner B";
  const hasBoth = Boolean(names.myName.trim() && names.partnerName.trim());
  const pairTitle = formatPairTitle(names.myName, names.partnerName);

  return { me, partner, pairTitle, hasBoth };
}

export function speakerDisplayName(speaker: PartnerSpeaker, names: PersonalNames): string {
  const labels = formatPartnerLabels(names);
  if (speaker === "partner_a") return labels.me;
  if (speaker === "partner_b") return labels.partner;
  return "Together";
}
