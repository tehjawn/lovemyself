"use client";

import {
  getActiveCouplesSpaceId,
  getPersonalNames,
  isOurselvesHidden,
  saveCachedCouplesSpaces,
  savePersonalNames,
  setActiveCouplesSpaceId,
  setOurselvesHidden,
  type PartnerSpeaker,
  type PersonalNames,
} from "@/lib/appSpace";
import { formatCouplesSpaceExport } from "@/lib/couplesExport";
import { isWebMode } from "@/lib/runtime";
import { safeSetLocalStorage } from "@/lib/storageHealth";
import { readSyncTombstones, recordSyncTombstone } from "@/lib/syncEvents";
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
  CouplesSpaceRecord,
  CouplesSpaceSummary,
  CouplesSpaceSyncBundle,
} from "@/modules/couples/types";
import type { WinStickerId } from "@/components/WinStickers";
import type { SoftSpotEmblemId } from "@/types/mirror";

const LEGACY_COUPLES_STORAGE_KEY = "loveourselves_data_v1";
const SPACES_STORAGE_KEY = "loveourselves_spaces_v2";

let cachedSpacesRaw: string | null = null;
let cachedSpacesStore: LocalSpacesStore | null = null;

interface LocalSpaceSlice {
  pulses: CouplesPulseRecord[];
  assessments: CouplesAssessmentRecord[];
  appreciations: CouplesAppreciationRecord[];
  loops: CouplesLoopRecord[];
  practiceSessions: CouplesPracticeRecord[];
  passReveals: CouplesPassRevealRecord[];
}

interface LocalSpacesStore {
  version: 2;
  activeSpaceId: string;
  ourselvesHidden: boolean;
  spaces: CouplesSpaceRecord[];
  dataBySpace: Record<string, LocalSpaceSlice>;
}

export interface CouplesSpacesState {
  spaces: CouplesSpaceSummary[];
  activeSpaceId: string;
  ourselvesHidden: boolean;
  myName: string;
  profile: PersonalNames;
  bundle: CouplesDataBundle;
}

function emptySlice(): LocalSpaceSlice {
  return {
    pulses: [],
    assessments: [],
    appreciations: [],
    loops: [],
    practiceSessions: [],
    passReveals: [],
  };
}

function emptyBundle(spaceId = ""): CouplesDataBundle {
  return {
    spaceId,
    space: null,
    spaces: [],
    ourselvesHidden: isOurselvesHidden(),
    profile: getPersonalNames(),
    pulses: [],
    assessments: [],
    appreciations: [],
    loops: [],
    practiceSessions: [],
    passReveals: [],
  };
}

function toSpaceSummaries(store: LocalSpacesStore): CouplesSpaceSummary[] {
  return [...store.spaces]
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "active" ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    })
    .map((s) => {
      const slice = store.dataBySpace[s.id] || emptySlice();
      return {
        ...s,
        counts: {
          pulses: slice.pulses.length,
          assessments: slice.assessments.length,
          appreciations: slice.appreciations.length,
          loops: slice.loops.length,
          practiceSessions: slice.practiceSessions.length,
          passReveals: slice.passReveals.length,
          talkSessions: 0,
        },
      };
    });
}

function readLocalSpacesStore(): LocalSpacesStore {
  if (typeof window === "undefined") {
    return {
      version: 2,
      activeSpaceId: "default",
      ourselvesHidden: false,
      spaces: [],
      dataBySpace: {},
    };
  }

  try {
    const raw = window.localStorage.getItem(SPACES_STORAGE_KEY);
    if (raw) {
      if (raw === cachedSpacesRaw && cachedSpacesStore) {
        return cachedSpacesStore;
      }
      const parsed = JSON.parse(raw) as Partial<LocalSpacesStore>;
      if (parsed && Array.isArray(parsed.spaces)) {
        const normalized: LocalSpacesStore = {
          version: 2,
          activeSpaceId: typeof parsed.activeSpaceId === "string" ? parsed.activeSpaceId : "",
          ourselvesHidden: Boolean(parsed.ourselvesHidden),
          spaces: parsed.spaces,
          dataBySpace:
            parsed.dataBySpace && typeof parsed.dataBySpace === "object"
              ? parsed.dataBySpace
              : {},
        };
        cachedSpacesRaw = raw;
        cachedSpacesStore = normalized;
        return normalized;
      }
    }
  } catch {
    // fall through to migration
  }

  // One-time migration from legacy loveourselves_data_v1
  const now = new Date().toISOString();
  const names = getPersonalNames();
  const hidden = isOurselvesHidden();
  let legacySlice = emptySlice();
  let legacyPartner = names.partnerName || "";

  try {
    const legacyRaw = window.localStorage.getItem(LEGACY_COUPLES_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as Partial<CouplesDataBundle>;
      if (parsed.profile?.partnerName && !legacyPartner) {
        legacyPartner = parsed.profile.partnerName;
      }
      legacySlice = {
        pulses: Array.isArray(parsed.pulses) ? parsed.pulses : [],
        assessments: Array.isArray(parsed.assessments) ? parsed.assessments : [],
        appreciations: Array.isArray(parsed.appreciations) ? parsed.appreciations : [],
        loops: Array.isArray(parsed.loops) ? parsed.loops : [],
        practiceSessions: Array.isArray(parsed.practiceSessions) ? parsed.practiceSessions : [],
        passReveals: Array.isArray(parsed.passReveals) ? parsed.passReveals : [],
      };
    }
  } catch {
    // ignore
  }

  const defaultSpace: CouplesSpaceRecord = {
    id: "default",
    partnerName: legacyPartner,
    label: "",
    status: "active",
    createdAt: now,
    archivedAt: null,
    updatedAt: now,
  };

  const migrated: LocalSpacesStore = {
    version: 2,
    activeSpaceId: hidden ? "" : "default",
    ourselvesHidden: hidden,
    spaces: [defaultSpace],
    dataBySpace: { default: legacySlice },
  };
  writeLocalSpacesStore(migrated);
  return migrated;
}

function resolveLocalActiveSpaceId(store: LocalSpacesStore, requestedSpaceId?: string): string {
  if (requestedSpaceId && store.spaces.some((s) => s.id === requestedSpaceId)) {
    return requestedSpaceId;
  }
  if (
    store.activeSpaceId &&
    store.spaces.some((s) => s.id === store.activeSpaceId && s.status === "active")
  ) {
    return store.activeSpaceId;
  }
  const firstActive = store.spaces.find((s) => s.status === "active");
  return firstActive ? firstActive.id : "";
}

function buildLocalBundle(store: LocalSpacesStore, requestedSpaceId?: string): CouplesDataBundle {
  const summaries = toSpaceSummaries(store);
  const resolvedId = resolveLocalActiveSpaceId(store, requestedSpaceId);
  const space = store.spaces.find((s) => s.id === resolvedId) || null;
  const slice = (resolvedId && store.dataBySpace[resolvedId]) || emptySlice();
  const names = getPersonalNames();
  const profile: PersonalNames = {
    myName: names.myName,
    partnerName: space?.partnerName || "",
  };

  return {
    spaceId: resolvedId,
    space,
    spaces: summaries,
    ourselvesHidden: store.ourselvesHidden,
    profile,
    pulses: slice.pulses,
    assessments: slice.assessments,
    appreciations: slice.appreciations,
    loops: slice.loops,
    practiceSessions: slice.practiceSessions,
    passReveals: slice.passReveals,
  };
}

function writeLocalSpacesStore(store: LocalSpacesStore) {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(store);
  cachedSpacesRaw = serialized;
  cachedSpacesStore = store;
  safeSetLocalStorage(SPACES_STORAGE_KEY, serialized);
  const summaries = toSpaceSummaries(store);
  saveCachedCouplesSpaces(summaries);
  setOurselvesHidden(store.ourselvesHidden);
  const activeId = resolveLocalActiveSpaceId(store);
  if (activeId) {
    setActiveCouplesSpaceId(activeId);
  }
}

function syncClientFromBundle(bundle: CouplesDataBundle) {
  if (Array.isArray(bundle.spaces)) {
    saveCachedCouplesSpaces(bundle.spaces);
  }
  if (typeof bundle.ourselvesHidden === "boolean") {
    setOurselvesHidden(bundle.ourselvesHidden);
  }
  if (bundle.spaceId) {
    setActiveCouplesSpaceId(bundle.spaceId);
  }
  if (bundle.profile) {
    const curr = getPersonalNames();
    const nextMy = bundle.profile.myName || curr.myName;
    const nextPartner = bundle.profile.partnerName ?? "";
    if (nextMy !== curr.myName || nextPartner !== curr.partnerName) {
      savePersonalNames({ myName: nextMy, partnerName: nextPartner });
    }
  }
}

function syncLocalSnapshotFromServer(
  bundle: CouplesDataBundle,
  spaces?: CouplesSpaceSummary[],
  activeSpaceId?: string,
  ourselvesHidden?: boolean
) {
  if (typeof window === "undefined") return;
  const store = readLocalSpacesStore();
  const targetSpaces = Array.isArray(spaces)
    ? spaces
    : Array.isArray(bundle.spaces)
      ? bundle.spaces
      : null;

  if (targetSpaces) {
    store.spaces = targetSpaces.map((s) => ({
      id: s.id,
      partnerName: s.partnerName,
      label: s.label || "",
      status: s.status,
      createdAt: s.createdAt,
      archivedAt: s.archivedAt,
      updatedAt: s.updatedAt,
    }));
  }
  if (typeof activeSpaceId === "string") {
    store.activeSpaceId = activeSpaceId;
  } else if (typeof bundle.spaceId === "string") {
    store.activeSpaceId = bundle.spaceId;
  }
  if (typeof ourselvesHidden === "boolean") {
    store.ourselvesHidden = ourselvesHidden;
  } else if (typeof bundle.ourselvesHidden === "boolean") {
    store.ourselvesHidden = bundle.ourselvesHidden;
  }
  if (bundle.spaceId) {
    store.dataBySpace[bundle.spaceId] = {
      pulses: bundle.pulses || [],
      assessments: bundle.assessments || [],
      appreciations: bundle.appreciations || [],
      loops: bundle.loops || [],
      practiceSessions: bundle.practiceSessions || [],
      passReveals: bundle.passReveals || [],
    };
  }

  safeSetLocalStorage(SPACES_STORAGE_KEY, JSON.stringify(store));
  safeSetLocalStorage(LEGACY_COUPLES_STORAGE_KEY, JSON.stringify(bundle));
  if (targetSpaces) {
    saveCachedCouplesSpaces(targetSpaces);
  }
  if (typeof store.ourselvesHidden === "boolean") {
    setOurselvesHidden(store.ourselvesHidden);
  }
  if (store.activeSpaceId) {
    setActiveCouplesSpaceId(store.activeSpaceId);
  }
  if (bundle.profile) {
    const curr = getPersonalNames();
    const nextMy = bundle.profile.myName || curr.myName;
    const nextPartner = bundle.profile.partnerName ?? "";
    if (nextMy !== curr.myName || nextPartner !== curr.partnerName) {
      savePersonalNames({ myName: nextMy, partnerName: nextPartner });
    }
  }
}

export async function loadCouplesData(spaceId?: string): Promise<CouplesDataBundle> {
  if (isWebMode()) {
    const store = readLocalSpacesStore();
    const bundle = buildLocalBundle(store, spaceId);
    syncClientFromBundle(bundle);
    return bundle;
  }
  try {
    const query = spaceId ? `?spaceId=${encodeURIComponent(spaceId)}` : "";
    const res = await fetch(`/api/couples/data${query}`, { cache: "no-store" });
    if (res.ok && res.headers.get("x-lovemyself-offline") !== "1") {
      const bundle = (await res.json()) as CouplesDataBundle;
      syncLocalSnapshotFromServer(bundle);
      return bundle;
    }
  } catch {
    // fallback cleanly to local snapshot if server is paused
  }
  const store = readLocalSpacesStore();
  return buildLocalBundle(store, spaceId);
}

export async function loadCouplesSpacesState(): Promise<CouplesSpacesState> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/spaces", { cache: "no-store" });
      if (res.ok && res.headers.get("x-lovemyself-offline") !== "1") {
        const data = (await res.json()) as CouplesSpacesState;
        syncLocalSnapshotFromServer(
          data.bundle,
          data.spaces,
          data.activeSpaceId,
          data.ourselvesHidden
        );
        return data;
      }
    } catch {
      // fallback locally
    }
  }

  const store = readLocalSpacesStore();
  const spaces = toSpaceSummaries(store);
  const activeSpaceId = resolveLocalActiveSpaceId(store);
  const bundle = buildLocalBundle(store, activeSpaceId);
  syncClientFromBundle(bundle);
  return {
    spaces,
    activeSpaceId,
    ourselvesHidden: store.ourselvesHidden,
    myName: bundle.profile.myName,
    profile: bundle.profile,
    bundle,
  };
}

export async function createCouplesSpace(input: {
  partnerName: string;
  label?: string;
  makeActive?: boolean;
}): Promise<CouplesSpacesState> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as CouplesSpacesState;
        syncLocalSnapshotFromServer(
          data.bundle,
          data.spaces,
          data.activeSpaceId,
          data.ourselvesHidden
        );
        return data;
      }
    } catch {
      // fallback locally
    }
  }

  const store = readLocalSpacesStore();
  const now = new Date().toISOString();
  const id = `space-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const partnerName = input.partnerName.trim().slice(0, 32);
  const label = (input.label || "").trim().slice(0, 32);
  const rec: CouplesSpaceRecord = {
    id,
    partnerName,
    label,
    status: "active",
    createdAt: now,
    archivedAt: null,
    updatedAt: now,
  };
  store.spaces = [rec, ...store.spaces];
  store.dataBySpace[id] = emptySlice();
  if (input.makeActive !== false) {
    store.activeSpaceId = id;
    store.ourselvesHidden = false;
  }
  writeLocalSpacesStore(store);
  const bundle = buildLocalBundle(store, store.activeSpaceId);
  syncClientFromBundle(bundle);
  return {
    spaces: toSpaceSummaries(store),
    activeSpaceId: store.activeSpaceId,
    ourselvesHidden: store.ourselvesHidden,
    myName: bundle.profile.myName,
    profile: bundle.profile,
    bundle,
  };
}

export async function selectCouplesSpace(spaceId: string): Promise<CouplesSpacesState> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "select", spaceId }),
      });
      if (res.ok) {
        const data = (await res.json()) as CouplesSpacesState;
        syncLocalSnapshotFromServer(
          data.bundle,
          data.spaces,
          data.activeSpaceId,
          data.ourselvesHidden
        );
        return data;
      }
    } catch {
      // fallback locally
    }
  }

  const store = readLocalSpacesStore();
  if (store.spaces.some((s) => s.id === spaceId)) {
    store.activeSpaceId = spaceId;
    store.ourselvesHidden = false;
  }
  writeLocalSpacesStore(store);
  const bundle = buildLocalBundle(store, store.activeSpaceId);
  syncClientFromBundle(bundle);
  return {
    spaces: toSpaceSummaries(store),
    activeSpaceId: store.activeSpaceId,
    ourselvesHidden: store.ourselvesHidden,
    myName: bundle.profile.myName,
    profile: bundle.profile,
    bundle,
  };
}

export async function updateCouplesSpace(
  spaceId: string,
  patch: { partnerName?: string; label?: string }
): Promise<CouplesSpacesState> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update", spaceId, ...patch }),
      });
      if (res.ok) {
        const data = (await res.json()) as CouplesSpacesState;
        syncLocalSnapshotFromServer(
          data.bundle,
          data.spaces,
          data.activeSpaceId,
          data.ourselvesHidden
        );
        return data;
      }
    } catch {
      // fallback locally
    }
  }

  const store = readLocalSpacesStore();
  const now = new Date().toISOString();
  store.spaces = store.spaces.map((s) => {
    if (s.id !== spaceId) return s;
    return {
      ...s,
      partnerName:
        patch.partnerName !== undefined
          ? patch.partnerName.trim().slice(0, 32)
          : s.partnerName,
      label: patch.label !== undefined ? patch.label.trim().slice(0, 32) : s.label,
      updatedAt: now,
    };
  });
  writeLocalSpacesStore(store);
  const bundle = buildLocalBundle(store, store.activeSpaceId);
  syncClientFromBundle(bundle);
  return {
    spaces: toSpaceSummaries(store),
    activeSpaceId: store.activeSpaceId,
    ourselvesHidden: store.ourselvesHidden,
    myName: bundle.profile.myName,
    profile: bundle.profile,
    bundle,
  };
}

export async function archiveCouplesSpace(spaceId: string): Promise<CouplesSpacesState> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "archive", spaceId }),
      });
      if (res.ok) {
        const data = (await res.json()) as CouplesSpacesState;
        syncLocalSnapshotFromServer(
          data.bundle,
          data.spaces,
          data.activeSpaceId,
          data.ourselvesHidden
        );
        return data;
      }
    } catch {
      // fallback locally
    }
  }

  const store = readLocalSpacesStore();
  const now = new Date().toISOString();
  store.spaces = store.spaces.map((s) =>
    s.id === spaceId ? { ...s, status: "archived", archivedAt: now, updatedAt: now } : s
  );
  const nextActive = store.spaces.find((s) => s.status === "active");
  if (nextActive) {
    if (store.activeSpaceId === spaceId) {
      store.activeSpaceId = nextActive.id;
    }
  } else {
    store.activeSpaceId = "";
    store.ourselvesHidden = true;
  }
  writeLocalSpacesStore(store);
  const bundle = buildLocalBundle(store, store.activeSpaceId);
  syncClientFromBundle(bundle);
  return {
    spaces: toSpaceSummaries(store),
    activeSpaceId: store.activeSpaceId,
    ourselvesHidden: store.ourselvesHidden,
    myName: bundle.profile.myName,
    profile: bundle.profile,
    bundle,
  };
}

export async function restoreCouplesSpace(
  spaceId: string,
  makeActive = true
): Promise<CouplesSpacesState> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", spaceId, makeActive }),
      });
      if (res.ok) {
        const data = (await res.json()) as CouplesSpacesState;
        syncLocalSnapshotFromServer(
          data.bundle,
          data.spaces,
          data.activeSpaceId,
          data.ourselvesHidden
        );
        return data;
      }
    } catch {
      // fallback locally
    }
  }

  const store = readLocalSpacesStore();
  const now = new Date().toISOString();
  store.spaces = store.spaces.map((s) =>
    s.id === spaceId ? { ...s, status: "active", archivedAt: null, updatedAt: now } : s
  );
  if (makeActive) {
    store.activeSpaceId = spaceId;
    store.ourselvesHidden = false;
  }
  writeLocalSpacesStore(store);
  const bundle = buildLocalBundle(store, store.activeSpaceId);
  syncClientFromBundle(bundle);
  return {
    spaces: toSpaceSummaries(store),
    activeSpaceId: store.activeSpaceId,
    ourselvesHidden: store.ourselvesHidden,
    myName: bundle.profile.myName,
    profile: bundle.profile,
    bundle,
  };
}

export async function deleteCouplesSpace(spaceId: string): Promise<CouplesSpacesState> {
  recordSyncTombstone("couples_space", spaceId);
  if (!isWebMode()) {
    try {
      const res = await fetch(
        `/api/couples/spaces?spaceId=${encodeURIComponent(spaceId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = (await res.json()) as CouplesSpacesState;
        syncLocalSnapshotFromServer(
          data.bundle,
          data.spaces,
          data.activeSpaceId,
          data.ourselvesHidden
        );
        return data;
      }
    } catch {
      // fallback locally
    }
  }

  const store = readLocalSpacesStore();
  store.spaces = store.spaces.filter((s) => s.id !== spaceId);
  delete store.dataBySpace[spaceId];
  const nextActive = store.spaces.find((s) => s.status === "active");
  if (!nextActive) {
    store.activeSpaceId = "";
    store.ourselvesHidden = true;
  } else if (store.activeSpaceId === spaceId) {
    store.activeSpaceId = nextActive.id;
  }
  writeLocalSpacesStore(store);
  const bundle = buildLocalBundle(store, store.activeSpaceId);
  syncClientFromBundle(bundle);
  return {
    spaces: toSpaceSummaries(store),
    activeSpaceId: store.activeSpaceId,
    ourselvesHidden: store.ourselvesHidden,
    myName: bundle.profile.myName,
    profile: bundle.profile,
    bundle,
  };
}

export async function toggleOurselvesHidden(hidden: boolean): Promise<CouplesSpacesState> {
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_hidden", hidden }),
      });
      if (res.ok) {
        const data = (await res.json()) as CouplesSpacesState;
        syncLocalSnapshotFromServer(
          data.bundle,
          data.spaces,
          data.activeSpaceId,
          data.ourselvesHidden
        );
        return data;
      }
    } catch {
      // fallback locally
    }
  }

  const store = readLocalSpacesStore();
  store.ourselvesHidden = hidden;
  if (!hidden && !store.spaces.some((s) => s.status === "active")) {
    const now = new Date().toISOString();
    const id = `space-${Date.now()}`;
    store.spaces = [
      {
        id,
        partnerName: "",
        label: "",
        status: "active",
        createdAt: now,
        archivedAt: null,
        updatedAt: now,
      },
      ...store.spaces,
    ];
    store.dataBySpace[id] = emptySlice();
    store.activeSpaceId = id;
  }
  writeLocalSpacesStore(store);
  const bundle = buildLocalBundle(store, store.activeSpaceId);
  syncClientFromBundle(bundle);
  return {
    spaces: toSpaceSummaries(store),
    activeSpaceId: store.activeSpaceId,
    ourselvesHidden: store.ourselvesHidden,
    myName: bundle.profile.myName,
    profile: bundle.profile,
    bundle,
  };
}

export function triggerCouplesSpaceExport(
  spaceId: string,
  format: "json" | "markdown"
) {
  if (typeof window === "undefined") return;
  if (!isWebMode()) {
    const url = `/api/couples/spaces/export?spaceId=${encodeURIComponent(spaceId)}&format=${format}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  const store = readLocalSpacesStore();
  const space = store.spaces.find((s) => s.id === spaceId) || null;
  const bundle = buildLocalBundle(store, spaceId);
  const exported = formatCouplesSpaceExport(bundle, space, format);
  const blob = new Blob([exported.content], { type: exported.mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = exported.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function collectWebCouplesSpacesForSync(): {
  spaces: CouplesSpaceSyncBundle[];
  ourselvesHidden: boolean;
} {
  const store = readLocalSpacesStore();
  return {
    ourselvesHidden: store.ourselvesHidden,
    spaces: store.spaces.map((s) => {
      const slice = store.dataBySpace[s.id] || emptySlice();
      return {
        space: s,
        ...slice,
      };
    }),
  };
}

export function mergeWebCouplesSpacesFromSync(
  incomingSpaces: CouplesSpaceSyncBundle[],
  tombstones?: Record<string, string>
): {
  couplesPulses: number;
  couplesAssessments: number;
  couplesAppreciations: number;
  couplesLoops: number;
  couplesPassReveals: number;
  couplesPractice: number;
} {
  const store = readLocalSpacesStore();
  const activeTombstones = tombstones ?? readSyncTombstones();
  const isDeleted = (col: string, id: string, itemTs?: string) => {
    const deletedAt = activeTombstones[`${col}:${id}`];
    if (!deletedAt) return false;
    return !itemTs || deletedAt >= itemTs;
  };

  // Prune any locally held spaces or items covered by incoming tombstones
  store.spaces = store.spaces.filter(
    (s) => !isDeleted("couples_space", s.id, s.updatedAt || s.createdAt)
  );
  for (const sid of Object.keys(store.dataBySpace)) {
    if (isDeleted("couples_space", sid)) {
      delete store.dataBySpace[sid];
      continue;
    }
    const curr = store.dataBySpace[sid];
    if (!curr) continue;
    store.dataBySpace[sid] = {
      ...curr,
      appreciations: (curr.appreciations || []).filter(
        (a) => !isDeleted("couples_appreciation", a.id, a.createdAt)
      ),
      loops: (curr.loops || []).filter(
        (l) => !isDeleted("couples_loop", l.id, l.updatedAt || l.createdAt)
      ),
      passReveals: (curr.passReveals || []).filter(
        (r) => !isDeleted("couples_reveal", r.id, r.createdAt)
      ),
    };
  }

  const counts = {
    couplesPulses: 0,
    couplesAssessments: 0,
    couplesAppreciations: 0,
    couplesLoops: 0,
    couplesPassReveals: 0,
    couplesPractice: 0,
  };

  const mergeArr = <T extends { id: string; createdAt?: string; updatedAt?: string }>(
    existing: T[],
    incoming: T[],
    tombstoneCol?: string
  ) => {
    const liveExisting = tombstoneCol
      ? existing.filter((i) => !isDeleted(tombstoneCol, i.id, i.updatedAt || i.createdAt))
      : existing;
    const seen = new Set(liveExisting.map((i) => i.id));
    const toAdd = (incoming || []).filter(
      (i) =>
        i &&
        i.id &&
        !seen.has(i.id) &&
        (!tombstoneCol || !isDeleted(tombstoneCol, i.id, i.updatedAt || i.createdAt))
    );
    return { merged: [...toAdd, ...liveExisting], added: toAdd.length };
  };

  for (const spBundle of incomingSpaces) {
    if (!spBundle?.space?.id) continue;
    const sid = spBundle.space.id;
    if (isDeleted("couples_space", sid, spBundle.space.updatedAt || spBundle.space.createdAt)) {
      continue;
    }
    if (!store.spaces.some((s) => s.id === sid)) {
      store.spaces.push(spBundle.space);
    }
    const curr = store.dataBySpace[sid] || emptySlice();
    const p = mergeArr(curr.pulses, spBundle.pulses || []);
    const a = mergeArr(curr.assessments, spBundle.assessments || []);
    const ap = mergeArr(curr.appreciations, spBundle.appreciations || [], "couples_appreciation");
    const l = mergeArr(curr.loops, spBundle.loops || [], "couples_loop");
    const pr = mergeArr(curr.practiceSessions, spBundle.practiceSessions || []);
    const rev = mergeArr(curr.passReveals, spBundle.passReveals || [], "couples_reveal");

    counts.couplesPulses += p.added;
    counts.couplesAssessments += a.added;
    counts.couplesAppreciations += ap.added;
    counts.couplesLoops += l.added;
    counts.couplesPractice += pr.added;
    counts.couplesPassReveals += rev.added;

    store.dataBySpace[sid] = {
      pulses: p.merged,
      assessments: a.merged,
      appreciations: ap.merged,
      loops: l.merged,
      practiceSessions: pr.merged,
      passReveals: rev.merged,
    };
  }

  writeLocalSpacesStore(store);
  return counts;
}

export async function syncPersonalNamesEverywhere(
  next: PersonalNames,
  options?: { spaceId?: string; updatePartner?: boolean }
): Promise<PersonalNames> {
  const shouldUpdatePartner = options?.updatePartner !== false;
  const store = readLocalSpacesStore();
  const targetSpaceId = resolveLocalActiveSpaceId(store, options?.spaceId);

  if (shouldUpdatePartner && targetSpaceId) {
    const now = new Date().toISOString();
    store.spaces = store.spaces.map((s) =>
      s.id === targetSpaceId
        ? { ...s, partnerName: next.partnerName.trim().slice(0, 32), updatedAt: now }
        : s
    );
    writeLocalSpacesStore(store);
  }

  const effectivePartner = shouldUpdatePartner
    ? next.partnerName
    : store.spaces.find((s) => s.id === targetSpaceId)?.partnerName || "";
  const cleaned: PersonalNames = {
    myName: next.myName.trim().slice(0, 32),
    partnerName: effectivePartner.trim().slice(0, 32),
  };
  savePersonalNames(cleaned);

  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          myName: cleaned.myName,
          partnerName: cleaned.partnerName,
          spaceId: options?.spaceId,
          updatePartner: shouldUpdatePartner,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          spaces?: CouplesSpaceSummary[];
        };
        if (Array.isArray(data.spaces)) {
          saveCachedCouplesSpaces(data.spaces);
        }
      }
    } catch {
      // already stored locally
    }
  }
  return cleaned;
}

function mutateLocalActiveSlice(
  updater: (slice: LocalSpaceSlice, now: string) => LocalSpaceSlice
): CouplesDataBundle {
  const store = readLocalSpacesStore();
  const now = new Date().toISOString();
  let spaceId = resolveLocalActiveSpaceId(store);
  if (!spaceId) {
    spaceId = `space-${Date.now()}`;
    store.spaces = [
      {
        id: spaceId,
        partnerName: getPersonalNames().partnerName || "",
        label: "",
        status: "active",
        createdAt: now,
        archivedAt: null,
        updatedAt: now,
      },
      ...store.spaces,
    ];
    store.activeSpaceId = spaceId;
    store.ourselvesHidden = false;
  }
  const curr = store.dataBySpace[spaceId] || emptySlice();
  store.dataBySpace[spaceId] = updater(curr, now);
  writeLocalSpacesStore(store);
  return buildLocalBundle(store, spaceId);
}

export async function createCouplesPulse(input: {
  speaker: PartnerSpeaker;
  connectionScore: number;
  tags: string[];
  gratitudeNote: string;
  needNote: string;
  loopIds: string[];
}): Promise<CouplesDataBundle> {
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "pulse", spaceId, ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  return mutateLocalActiveSlice((slice, now) => {
    const pulse: CouplesPulseRecord = {
      id: `us-pulse-${Date.now()}`,
      entryDate: now.slice(0, 10),
      createdAt: now,
      ...input,
    };
    return {
      ...slice,
      pulses: [pulse, ...slice.pulses],
      loops: slice.loops.map((l) =>
        input.loopIds.includes(l.id)
          ? { ...l, cameUpCount: l.cameUpCount + 1, updatedAt: now }
          : l
      ),
    };
  });
}

export async function createCouplesAssessment(input: {
  speaker: PartnerSpeaker;
  overallScore: number;
  pillarScores: Record<CouplesPillarId, number>;
  answers: Record<number, number>;
  archetypeName: string;
}): Promise<CouplesDataBundle> {
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "assessment", spaceId, ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  return mutateLocalActiveSlice((slice, now) => {
    const rec: CouplesAssessmentRecord = {
      id: `us-assess-${Date.now()}`,
      createdAt: now,
      ...input,
    };
    return {
      ...slice,
      assessments: [rec, ...slice.assessments],
    };
  });
}

export async function createCouplesAppreciation(input: {
  author: PartnerSpeaker;
  title: string;
  note?: string;
  sticker: WinStickerId;
  entryDate?: string;
}): Promise<CouplesDataBundle> {
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "appreciation", spaceId, ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  return mutateLocalActiveSlice((slice, now) => {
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
    return {
      ...slice,
      appreciations: [item, ...slice.appreciations],
    };
  });
}

export async function togglePinCouplesAppreciation(id: string): Promise<CouplesDataBundle> {
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "appreciation", id, spaceId, action: "toggle_pin" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  return mutateLocalActiveSlice((slice) => ({
    ...slice,
    appreciations: slice.appreciations
      .map((a) => (a.id === id ? { ...a, pinned: !a.pinned } : a))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)),
  }));
}

export async function deleteCouplesAppreciation(id: string): Promise<CouplesDataBundle> {
  recordSyncTombstone("couples_appreciation", id);
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch(
        `/api/couples/data?entity=appreciation&id=${encodeURIComponent(id)}&spaceId=${encodeURIComponent(spaceId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  return mutateLocalActiveSlice((slice) => ({
    ...slice,
    appreciations: slice.appreciations.filter((a) => a.id !== id),
  }));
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
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "loop", spaceId, ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  return mutateLocalActiveSlice((slice, now) => {
    const loop: CouplesLoopRecord = {
      id: `us-loop-${Date.now()}`,
      ...input,
      cameUpCount: 0,
      repairedCount: 0,
      lastRepairedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    return {
      ...slice,
      loops: [loop, ...slice.loops],
    };
  });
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
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "loop", id, spaceId, ...patch }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  return mutateLocalActiveSlice((slice, now) => ({
    ...slice,
    loops: slice.loops.map((l) => {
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
    }),
  }));
}

export async function deleteCouplesLoop(id: string): Promise<CouplesDataBundle> {
  recordSyncTombstone("couples_loop", id);
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch(
        `/api/couples/data?entity=loop&id=${encodeURIComponent(id)}&spaceId=${encodeURIComponent(spaceId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  return mutateLocalActiveSlice((slice) => ({
    ...slice,
    loops: slice.loops.filter((l) => l.id !== id),
  }));
}

export async function recordCouplesPractice(input: {
  scenarioId: string;
  scenarioTitle: string;
  pillar: CouplesPillarId;
  score: number;
}): Promise<{ id: string; bundle: CouplesDataBundle }> {
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "practice", spaceId, ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { id: string; bundle: CouplesDataBundle };
        if (data?.bundle) syncLocalSnapshotFromServer(data.bundle);
        return data;
      }
    } catch {
      // fallback
    }
  }

  const id = `us-prac-${Date.now()}`;
  const bundle = mutateLocalActiveSlice((slice, now) => {
    const rec: CouplesPracticeRecord = {
      id,
      ...input,
      feeling: null,
      createdAt: now,
    };
    return {
      ...slice,
      practiceSessions: [rec, ...slice.practiceSessions],
    };
  });
  return { id, bundle };
}

export async function updateCouplesPracticeFeeling(
  id: string,
  feeling: string
): Promise<CouplesDataBundle> {
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "practice", id, spaceId, feeling }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback
    }
  }

  return mutateLocalActiveSlice((slice) => ({
    ...slice,
    practiceSessions: slice.practiceSessions.map((p) =>
      p.id === id ? { ...p, feeling } : p
    ),
  }));
}

export async function createCouplesPassReveal(input: {
  promptId: string;
  promptText: string;
  partnerAAnswer: string;
  partnerBAnswer: string;
  entryDate?: string;
}): Promise<CouplesDataBundle> {
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/couples/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "pass_reveal", spaceId, ...input }),
      });
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  return mutateLocalActiveSlice((slice, now) => {
    const rec: CouplesPassRevealRecord = {
      id: `us-reveal-${Date.now()}`,
      entryDate: input.entryDate || now.slice(0, 10),
      promptId: input.promptId,
      promptText: input.promptText.trim(),
      partnerAAnswer: input.partnerAAnswer.trim(),
      partnerBAnswer: input.partnerBAnswer.trim(),
      createdAt: now,
    };
    return {
      ...slice,
      passReveals: [rec, ...(slice.passReveals || [])],
    };
  });
}

export async function deleteCouplesPassReveal(id: string): Promise<CouplesDataBundle> {
  recordSyncTombstone("couples_reveal", id);
  const spaceId = getActiveCouplesSpaceId();
  if (!isWebMode()) {
    try {
      const res = await fetch(
        `/api/couples/data?entity=pass_reveal&id=${encodeURIComponent(id)}&spaceId=${encodeURIComponent(spaceId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = (await res.json()) as { bundle?: CouplesDataBundle };
        if (data?.bundle) {
          syncLocalSnapshotFromServer(data.bundle);
          return data.bundle;
        }
      }
    } catch {
      // fallback locally
    }
  }

  return mutateLocalActiveSlice((slice) => ({
    ...slice,
    passReveals: (slice.passReveals || []).filter((r) => r.id !== id),
  }));
}

export { emptyBundle };
