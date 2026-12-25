"use client";

export type AppSpace = "myself" | "ourselves";
export type PartnerSpeaker = "partner_a" | "partner_b" | "together";

export interface PersonalNames {
  myName: string;
  partnerName: string;
}

const SPACE_KEY = "lovemyself_active_space_v1";
const NAMES_KEY = "lovemyself_personal_names_v1";

type SpaceListener = (space: AppSpace) => void;
type NamesListener = (names: PersonalNames) => void;

const spaceListeners = new Set<SpaceListener>();
const namesListeners = new Set<NamesListener>();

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
}

export function subscribePersonalNames(fn: NamesListener): () => void {
  namesListeners.add(fn);
  return () => namesListeners.delete(fn);
}

export function formatPartnerLabels(names: PersonalNames) {
  const me = names.myName.trim() || "Partner A";
  const partner = names.partnerName.trim() || "Partner B";
  const hasBoth = Boolean(names.myName.trim() && names.partnerName.trim());
  const pairTitle = hasBoth
    ? `${me} & ${partner}`
    : names.partnerName.trim()
      ? `You & ${partner}`
      : names.myName.trim()
        ? `${me} & Partner`
        : "You & Partner";

  return { me, partner, pairTitle, hasBoth };
}

export function speakerDisplayName(speaker: PartnerSpeaker, names: PersonalNames): string {
  const labels = formatPartnerLabels(names);
  if (speaker === "partner_a") return labels.me;
  if (speaker === "partner_b") return labels.partner;
  return "Together";
}
