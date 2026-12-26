"use client";

import {
  getPersonalNames,
  savePersonalNames,
  type PartnerSpeaker,
  type PersonalNames,
} from "@/lib/appSpace";
import { isWebMode } from "@/lib/webStore";
import { safeSetLocalStorage } from "@/lib/storageHealth";
import type { CouplesPillarId } from "@/modules/couples/pillars";
import type {
  CouplesAppreciationRecord,
  CouplesAssessmentRecord,
  CouplesDataBundle,
  CouplesLoopRecord,
  CouplesLoopStage,
  CouplesPassRevealRecord,
  CouplesPracticeRecord,
  CouplesPulseRecord,
} from "@/modules/couples/types";
import type { WinStickerId } from "@/components/WinStickers";
import type { SoftSpotEmblemId } from "@/types/mirror";

const COUPLES_STORAGE_KEY = "loveourselves_data_v1";

function emptyBundle(): CouplesDataBundle {
  return {
    profile: getPersonalNames(),
    pulses: [],
    assessments: [],
    appreciations: [],
    loops: [],
    practiceSessions: [],
    passReveals: [],
  };
}

function readLocalBundle(): CouplesDataBundle {
  if (typeof window === "undefined") return emptyBundle();
  try {
    const raw = window.localStorage.getItem(COUPLES_STORAGE_KEY);
    if (!raw) return emptyBundle();
    const parsed = JSON.parse(raw) as Partial<CouplesDataBundle>;
    return {
      profile: parsed.profile ?? getPersonalNames(),
      pulses: Array.isArray(parsed.pulses) ? parsed.pulses : [],
      assessments: Array.isArray(parsed.assessments) ? parsed.assessments : [],
      appreciations: Array.isArray(parsed.appreciations) ? parsed.appreciations : [],
      loops: Array.isArray(parsed.loops) ? parsed.loops : [],
      practiceSessions: Array.isArray(parsed.practiceSessions)
        ? parsed.practiceSessions
        : [],
      passReveals: Array.isArray(parsed.passReveals) ? parsed.passReveals : [],
    };
  } catch {
    return emptyBundle();
  }
}

function writeLocalBundle(bundle: CouplesDataBundle) {
  if (typeof window === "undefined") return;
  safeSetLocalStorage(COUPLES_STORAGE_KEY, JSON.stringify(bundle));
}

export async function loadCouplesData(): Promise<CouplesDataBundle> {
  if (isWebMode()) {
    const b = readLocalBundle();
    b.profile = getPersonalNames();
    return b;
  }
  try {
    const res = await fetch("/api/couples/data", { cache: "no-store" });
    if (res.ok && res.headers.get("x-lovemyself-offline") !== "1") {
      const bundle = (await res.json()) as CouplesDataBundle;
      writeLocalBundle(bundle);
      if (bundle.profile && (bundle.profile.myName || bundle.profile.partnerName)) {
        savePersonalNames(bundle.profile);
      }
      return bundle;
    }
  } catch {
    // fallback cleanly to local snapshot if server is paused
  }
  return readLocalBundle();
}

export async function syncPersonalNamesEverywhere(next: PersonalNames): Promise<PersonalNames> {
  savePersonalNames(next);
  const b = readLocalBundle();
  b.profile = next;
  writeLocalBundle(b);

  if (!isWebMode()) {
    try {
      await fetch("/api/couples/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
    } catch {
      // already stored locally
    }
  }
  return next;
}

export async function createCouplesPulse(input: {
  speaker: PartnerSpeaker;
  connectionScore: number;
  tags: string[];
  gratitudeNote: string;
  needNote: string;
  loopIds: string[];
}): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "pulse", ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  const now = new Date().toISOString();
  const bundle = readLocalBundle();
  const pulse: CouplesPulseRecord = {
    id: `us-pulse-${Date.now()}`,
    entryDate: now.slice(0, 10),
    createdAt: now,
    ...input,
  };
  bundle.pulses = [pulse, ...bundle.pulses];
  bundle.loops = bundle.loops.map((l) =>
    input.loopIds.includes(l.id)
      ? { ...l, cameUpCount: l.cameUpCount + 1, updatedAt: now }
      : l
  );
  writeLocalBundle(bundle);
  return bundle;
}

export async function createCouplesAssessment(input: {
  speaker: PartnerSpeaker;
  overallScore: number;
  pillarScores: Record<CouplesPillarId, number>;
  answers: Record<number, number>;
  archetypeName: string;
}): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "assessment", ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  const now = new Date().toISOString();
  const bundle = readLocalBundle();
  const rec: CouplesAssessmentRecord = {
    id: `us-assess-${Date.now()}`,
    createdAt: now,
    ...input,
  };
  bundle.assessments = [rec, ...bundle.assessments];
  writeLocalBundle(bundle);
  return bundle;
}

export async function createCouplesAppreciation(input: {
  author: PartnerSpeaker;
  title: string;
  note?: string;
  sticker: WinStickerId;
  entryDate?: string;
}): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "appreciation", ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  const now = new Date().toISOString();
  const bundle = readLocalBundle();
  const item: CouplesAppreciationRecord = {
    id: `us-app-${Date.now()}`,
    author: input.author,
    title: input.title.trim(),
    note: (input.note || "").trim(),
    sticker: input.sticker,
    entryDate: input.entryDate || now.slice(0, 10),
    pinned: false,
    createdAt: now,
  };
  bundle.appreciations = [item, ...bundle.appreciations];
  writeLocalBundle(bundle);
  return bundle;
}

export async function togglePinCouplesAppreciation(id: string): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "appreciation", id, action: "toggle_pin" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  const bundle = readLocalBundle();
  bundle.appreciations = bundle.appreciations
    .map((a) => (a.id === id ? { ...a, pinned: !a.pinned } : a))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  writeLocalBundle(bundle);
  return bundle;
}

export async function deleteCouplesAppreciation(id: string): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch(
        `/api/couples/data?entity=appreciation&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  const bundle = readLocalBundle();
  bundle.appreciations = bundle.appreciations.filter((a) => a.id !== id);
  writeLocalBundle(bundle);
  return bundle;
}

export async function createCouplesLoop(input: {
  title: string;
  emblem: SoftSpotEmblemId;
  stage: CouplesLoopStage;
  pauseSignal: string;
  partnerAFeels: string;
  partnerBFeels: string;
  repairRitual: string;
  pillar: CouplesPillarId | null;
}): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "loop", ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  const now = new Date().toISOString();
  const bundle = readLocalBundle();
  const loop: CouplesLoopRecord = {
    id: `us-loop-${Date.now()}`,
    ...input,
    cameUpCount: 0,
    repairedCount: 0,
    lastRepairedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  bundle.loops = [loop, ...bundle.loops];
  writeLocalBundle(bundle);
  return bundle;
}

export async function updateCouplesLoop(
  id: string,
  patch: {
    action?: "came_up" | "repaired";
    title?: string;
    emblem?: SoftSpotEmblemId;
    stage?: CouplesLoopStage;
    pauseSignal?: string;
    partnerAFeels?: string;
    partnerBFeels?: string;
    repairRitual?: string;
    pillar?: CouplesPillarId | null;
  }
): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "loop", id, ...patch }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  const now = new Date().toISOString();
  const bundle = readLocalBundle();
  bundle.loops = bundle.loops.map((l) => {
    if (l.id !== id) return l;
    if (patch.action === "came_up") {
      return { ...l, cameUpCount: l.cameUpCount + 1, updatedAt: now };
    }
    if (patch.action === "repaired") {
      return {
        ...l,
        repairedCount: l.repairedCount + 1,
        lastRepairedAt: now,
        updatedAt: now,
      };
    }
    return { ...l, ...patch, updatedAt: now };
  });
  writeLocalBundle(bundle);
  return bundle;
}

export async function deleteCouplesLoop(id: string): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch(
        `/api/couples/data?entity=loop&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  const bundle = readLocalBundle();
  bundle.loops = bundle.loops.filter((l) => l.id !== id);
  writeLocalBundle(bundle);
  return bundle;
}

export async function recordCouplesPractice(input: {
  scenarioId: string;
  scenarioTitle: string;
  pillar: CouplesPillarId;
  score: number;
}): Promise<{ id: string; bundle: CouplesDataBundle }> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "practice", ...input }),
      });
      if (res.ok) {
        return (await res.json()) as { id: string; bundle: CouplesDataBundle };
      }
    } catch {
      // fallback
    }
  }

  const id = `us-prac-${Date.now()}`;
  const now = new Date().toISOString();
  const bundle = readLocalBundle();
  const rec: CouplesPracticeRecord = {
    id,
    ...input,
    feeling: null,
    createdAt: now,
  };
  bundle.practiceSessions = [rec, ...bundle.practiceSessions];
  writeLocalBundle(bundle);
  return { id, bundle };
}

export async function updateCouplesPracticeFeeling(
  id: string,
  feeling: string
): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "practice", id, feeling }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  const bundle = readLocalBundle();
  bundle.practiceSessions = bundle.practiceSessions.map((p) =>
    p.id === id ? { ...p, feeling } : p
  );
  writeLocalBundle(bundle);
  return bundle;
}

export async function createCouplesPassReveal(input: {
  promptId: string;
  promptText: string;
  partnerAAnswer: string;
  partnerBAnswer: string;
  entryDate?: string;
}): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "pass_reveal", ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  const now = new Date().toISOString();
  const bundle = readLocalBundle();
  const rec: CouplesPassRevealRecord = {
    id: `us-reveal-${Date.now()}`,
    entryDate: input.entryDate || now.slice(0, 10),
    promptId: input.promptId,
    promptText: input.promptText.trim(),
    partnerAAnswer: input.partnerAAnswer.trim(),
    partnerBAnswer: input.partnerBAnswer.trim(),
    createdAt: now,
  };
  bundle.passReveals = [rec, ...(bundle.passReveals || [])];
  writeLocalBundle(bundle);
  return bundle;
}

export async function deleteCouplesPassReveal(id: string): Promise<CouplesDataBundle> {
  if (!isWebMode()) {
    try {
      const res = await fetch(
        `/api/couples/data?entity=pass_reveal&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          writeLocalBundle(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  const bundle = readLocalBundle();
  bundle.passReveals = (bundle.passReveals || []).filter((r) => r.id !== id);
  writeLocalBundle(bundle);
  return bundle;
}
