"use client";

import { isWebMode } from "@/lib/webStore";
import { emitLocalMutation, recordSyncTombstone, type SyncTombstoneCollection } from "@/lib/syncEvents";

export type ServerStatus = "online" | "checking" | "offline";

export interface QueuedMutation {
  id: string;
  url: string;
  method: "POST" | "PATCH" | "DELETE";
  body: string | null;
  tempId?: string;
  label: string;
  createdAt: string;
}

export interface OfflineSyncState {
  status: ServerStatus;
  pendingCount: number;
  syncing: boolean;
  lastSyncedCount: number;
  lastCheckedAt: string | null;
  swRegistered: boolean;
  lastFailureReason: string | null;
}

const CACHE_KEY = "mirror_offline_api_cache_v1";
const QUEUE_KEY = "mirror_offline_queue_v1";
const BYPASS_HEADER = "x-lovemyself-bypass-offline";

type Listener = (state: OfflineSyncState) => void;

const listeners = new Set<Listener>();
let installed = false;
let rawFetch: typeof window.fetch | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let syncBannerTimer: ReturnType<typeof setTimeout> | null = null;
let lastProbeMs = 0;

let state: OfflineSyncState = {
  status: "online",
  pendingCount: 0,
  syncing: false,
  lastSyncedCount: 0,
  lastCheckedAt: null,
  swRegistered: false,
  lastFailureReason: null,
};

function emit() {
  const snap = { ...state };
  for (const fn of listeners) fn(snap);
}

function setState(partial: Partial<OfflineSyncState>) {
  state = { ...state, ...partial };
  emit();
}

export function getOfflineState(): OfflineSyncState {
  return { ...state };
}

export function subscribeOfflineState(fn: Listener): () => void {
  listeners.add(fn);
  fn(getOfflineState());
  return () => listeners.delete(fn);
}

// ---------- Local Cache & Queue Helpers (in-memory hot cache + debounced disk flush) ----------

let memCacheMap: Record<string, unknown> | null = null;
let cacheFlushTimer: ReturnType<typeof setTimeout> | null = null;
let pageHideFlushBound = false;

const MAX_OFFLINE_CACHE_CHARS = 450_000; // ~900 KB UTF-16 budget for disposable API cache

function trimCacheMapToBudget(map: Record<string, unknown>): string {
  let serialized = JSON.stringify(map);
  if (serialized.length <= MAX_OFFLINE_CACHE_CHARS) return serialized;

  // Evict largest cached API snapshots first until within budget
  const sized = Object.entries(map)
    .map(([k, v]) => ({ k, len: JSON.stringify(v).length }))
    .sort((a, b) => b.len - a.len);

  for (const item of sized) {
    delete map[item.k];
    serialized = JSON.stringify(map);
    if (serialized.length <= MAX_OFFLINE_CACHE_CHARS) break;
  }
  return serialized;
}

function flushCacheMapNow() {
  if (typeof window === "undefined" || !memCacheMap) return;
  if (cacheFlushTimer) {
    clearTimeout(cacheFlushTimer);
    cacheFlushTimer = null;
  }
  try {
    const serialized = trimCacheMapToBudget(memCacheMap);
    window.localStorage.setItem(CACHE_KEY, serialized);
  } catch {
    // If quota is tight, drop disposable API cache cleanly rather than blocking user saves
    try {
      window.localStorage.removeItem(CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

function readCacheMap(): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  if (memCacheMap) return memCacheMap;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) {
      memCacheMap = {};
      return memCacheMap;
    }
    const parsed = JSON.parse(raw);
    const resolved: Record<string, unknown> =
      parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    memCacheMap = resolved;
    return resolved;
  } catch {
    memCacheMap = {};
    return memCacheMap;
  }
}

function writeCacheMap(map: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  memCacheMap = map;
  if (!pageHideFlushBound) {
    pageHideFlushBound = true;
    window.addEventListener("pagehide", flushCacheMapNow);
  }
  if (cacheFlushTimer) clearTimeout(cacheFlushTimer);
  cacheFlushTimer = setTimeout(flushCacheMapNow, 350);
}

function saveCachedGet(key: string, payload: unknown) {
  const map = readCacheMap();
  map[key] = payload;
  writeCacheMap(map);
}

function getCachedGet(key: string): unknown | undefined {
  const map = readCacheMap();
  if (key in map) return map[key];
  // Fallback to base pathname without query params (e.g. /api/check-ins?limit=3 -> /api/check-ins)
  const base = key.split("?")[0];
  if (base in map) return map[base];
  return undefined;
}

function readQueue(): QueuedMutation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedMutation[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore
  }
  setState({ pendingCount: queue.length });
}

function enqueueMutation(item: Omit<QueuedMutation, "id" | "createdAt">) {
  const queue = readQueue();
  queue.push({
    ...item,
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  });
  writeQueue(queue);
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "x-lovemyself-offline": "1",
    },
  });
}

function isCacheableGetPath(pathname: string): boolean {
  return (
    pathname === "/api/wins" ||
    pathname === "/api/epiphanies" ||
    pathname === "/api/soft-spots" ||
    pathname === "/api/check-ins" ||
    pathname === "/api/assessments" ||
    pathname === "/api/practice" ||
    pathname === "/api/analytics" ||
    pathname === "/api/markers" ||
    pathname === "/api/reviews" ||
    pathname === "/api/biometrics" ||
    pathname === "/api/settings" ||
    pathname === "/api/talk" ||
    pathname === "/api/couples/data" ||
    pathname === "/api/couples/spaces" ||
    pathname === "/api/couples/talk" ||
    pathname === "/api/health"
  );
}

function fallbackPayloadForGet(pathname: string): unknown {
  switch (pathname) {
    case "/api/wins":
      return { wins: [] };
    case "/api/epiphanies":
      return {
        epiphanies: [],
        libraryState: { unlockedIds: [], lastDailyTurnDate: null, browseAll: false },
        activityCounts: {
          checkIns: 0,
          wins: 0,
          practice: 0,
          assessments: 0,
          personalEpiphanies: 0,
        },
      };
    case "/api/soft-spots":
      return { softSpots: [] };
    case "/api/check-ins":
      return { checkIns: [] };
    case "/api/assessments":
      return { attempts: [] };
    case "/api/practice":
      return { sessions: [], customScenarios: [] };
    case "/api/markers":
      return { markers: [], summary: { green: 0, yellow: 0, red: 0, total: 20 } };
    case "/api/reviews":
      return { reviews: [] };
    case "/api/biometrics":
      return { biometrics: [], sampleCsv: "" };
    case "/api/talk":
    case "/api/couples/talk":
      return {
        sessions: [],
        activeSessionId: null,
        messages: [],
        ollama: { reachable: false, modelInstalled: false, model: "local" },
      };
    case "/api/couples/spaces":
      return {
        spaces: [],
        activeSpaceId: "",
        ourselvesHidden: false,
        myName: "",
        profile: { myName: "", partnerName: "" },
        bundle: {
          profile: { myName: "", partnerName: "" },
          pulses: [],
          assessments: [],
          appreciations: [],
          loops: [],
          practiceSessions: [],
          passReveals: [],
        },
      };
    case "/api/couples/data":
      return {
        profile: { myName: "", partnerName: "" },
        pulses: [],
        assessments: [],
        appreciations: [],
        loops: [],
        practiceSessions: [],
        passReveals: [],
      };
    case "/api/analytics":
      return {
        summary: {
          totalCheckIns: 0,
          markerMaturityIndex: 0,
          recentMaturitySignal: 0,
          recentRestraint: 0,
          recentAnxiety: 0,
          avgSleepScore: 0,
          avgHrvMs: 0,
        },
        timeline: [],
        assessmentTimeline: [],
        sleepCorrelation: [],
        tensionHeatmap: [],
        tagHeatmap: [],
        mostPracticedMarkers: [],
      };
    case "/api/stt":
      return { ready: false };
    case "/api/health":
      return {
        sqliteReady: false,
        ollama: { reachable: false, configuredModel: "local", modelInstalled: false, availableModels: [], baseUrl: "http://127.0.0.1:11434" },
        whisper: { ready: false, binaryAvailable: false, binaryPath: "", modelAvailable: false, modelPath: "", ffmpegAvailable: false },
      };
    default:
      return {};
  }
}

// ---------- Optimistic Offline Mutation Handlers ----------

function handleOfflineMutation(
  pathname: string,
  method: "POST" | "PATCH" | "DELETE",
  rawBody: string | null
): Response {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  let body: Record<string, unknown> = {};
  if (rawBody) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      body = {};
    }
  }

  // 1. Small Wins
  if (pathname === "/api/wins" && method === "POST") {
    const tempId = `offline-win-${Date.now()}`;
    const win = {
      id: tempId,
      title: String(body.title || "").trim(),
      note: String(body.note || "").trim(),
      sticker: String(body.sticker || "daisy"),
      winDate: String(body.winDate || today),
      pinned: false,
      createdAt: now,
    };
    const cached = (getCachedGet("/api/wins") as { wins?: Record<string, unknown>[] }) || {};
    const wins = [win, ...(Array.isArray(cached.wins) ? cached.wins : [])];
    saveCachedGet("/api/wins", { wins });
    enqueueMutation({
      url: "/api/wins",
      method: "POST",
      body: rawBody,
      tempId,
      label: "Small win",
    });
    return jsonResponse({ win, wins }, 201);
  }

  if (pathname.startsWith("/api/wins/") && (method === "PATCH" || method === "DELETE")) {
    const id = decodeURIComponent(pathname.slice("/api/wins/".length));
    const cached = (getCachedGet("/api/wins") as { wins?: Record<string, unknown>[] }) || {};
    let wins = Array.isArray(cached.wins) ? [...cached.wins] : [];
    if (method === "DELETE") {
      wins = wins.filter((w) => String(w.id) !== id);
    } else {
      wins = wins.map((w) =>
        String(w.id) === id ? { ...w, pinned: !w.pinned } : w
      );
    }
    saveCachedGet("/api/wins", { wins });
    enqueueMutation({
      url: pathname,
      method,
      body: rawBody,
      label: method === "DELETE" ? "Remove win" : "Update win",
    });
    return jsonResponse({ ok: true, id, wins }, 200);
  }

  // 2. Patterns (Soft Spots API)
  if (pathname === "/api/soft-spots" && method === "POST") {
    const tempId = `offline-pattern-${Date.now()}`;
    const spot = {
      id: tempId,
      title: String(body.title || "").trim(),
      emblem: String(body.emblem || "pebble"),
      stage: String(body.stage || "tender"),
      gentleAnchor: String(body.gentleAnchor || "").trim(),
      protecting: String(body.protecting || "").trim(),
      bodyCues: Array.isArray(body.bodyCues) ? body.bodyCues : [],
      oldReflexes: Array.isArray(body.oldReflexes) ? body.oldReflexes : [],
      dimension: typeof body.dimension === "string" ? body.dimension : null,
      visitedCount: 0,
      handledCount: 0,
      lastVisitedAt: null,
      lastHandledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    const cached =
      (getCachedGet("/api/soft-spots") as { softSpots?: Record<string, unknown>[] }) || {};
    const softSpots = [spot, ...(Array.isArray(cached.softSpots) ? cached.softSpots : [])];
    saveCachedGet("/api/soft-spots", { softSpots });
    enqueueMutation({
      url: "/api/soft-spots",
      method: "POST",
      body: rawBody,
      tempId,
      label: "Pattern",
    });
    return jsonResponse({ softSpot: spot, softSpots }, 201);
  }

  if (pathname.startsWith("/api/soft-spots/") && (method === "PATCH" || method === "DELETE")) {
    const id = decodeURIComponent(pathname.slice("/api/soft-spots/".length));
    const cached =
      (getCachedGet("/api/soft-spots") as { softSpots?: Record<string, unknown>[] }) || {};
    let softSpots = Array.isArray(cached.softSpots) ? [...cached.softSpots] : [];

    if (method === "DELETE") {
      softSpots = softSpots.filter((s) => String(s.id) !== id);
    } else {
      softSpots = softSpots.map((s) => {
        if (String(s.id) !== id) return s;
        if (body.action === "visited") {
          return {
            ...s,
            visitedCount: Number(s.visitedCount || 0) + 1,
            lastVisitedAt: now,
            updatedAt: now,
          };
        }
        if (body.action === "handled") {
          return {
            ...s,
            handledCount: Number(s.handledCount || 0) + 1,
            lastHandledAt: now,
            updatedAt: now,
          };
        }
        return {
          ...s,
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.emblem !== undefined ? { emblem: body.emblem } : {}),
          ...(body.stage !== undefined ? { stage: body.stage } : {}),
          ...(body.gentleAnchor !== undefined ? { gentleAnchor: body.gentleAnchor } : {}),
          ...(body.protecting !== undefined ? { protecting: body.protecting } : {}),
          ...(body.bodyCues !== undefined ? { bodyCues: body.bodyCues } : {}),
          ...(body.oldReflexes !== undefined ? { oldReflexes: body.oldReflexes } : {}),
          ...(body.dimension !== undefined ? { dimension: body.dimension } : {}),
          updatedAt: now,
        };
      });
    }

    saveCachedGet("/api/soft-spots", { softSpots });
    enqueueMutation({
      url: pathname,
      method,
      body: rawBody,
      label: method === "DELETE" ? "Remove pattern" : "Update pattern",
    });
    const updated = softSpots.find((s) => String(s.id) === id);
    return jsonResponse({ deleted: method === "DELETE", id, softSpot: updated, softSpots }, 200);
  }

  // 3. Daily Pulse Check-ins (JSON mode)
  if (pathname === "/api/check-ins" && method === "POST") {
    const tempId = `offline-checkin-${Date.now()}`;
    const checkIn = {
      id: tempId,
      entryDate: String(body.entryDate || today),
      createdAt: now,
      anxietyScore: Number(body.anxietyScore ?? 5),
      moodScore: Number(body.moodScore ?? 6),
      tensionMap: body.tensionMap || {},
      triggerText: String(body.triggerText || ""),
      underlyingFear: String(body.underlyingFear || ""),
      restraintWin: String(body.restraintWin || ""),
      journalText: String(body.journalText || ""),
      contextTags: Array.isArray(body.contextTags) ? body.contextTags : [],
      mediaType: "none",
      mediaPath: null,
      transcript: "",
      transcriptSource: "none",
      prosody: null,
      facialCues: null,
      analysis: null,
      isDemo: false,
    };
    const cached =
      (getCachedGet("/api/check-ins") as { checkIns?: Record<string, unknown>[] }) || {};
    const checkIns = [checkIn, ...(Array.isArray(cached.checkIns) ? cached.checkIns : [])];
    saveCachedGet("/api/check-ins", { checkIns });
    saveCachedGet("/api/check-ins?limit=3", { checkIns: checkIns.slice(0, 3) });
    enqueueMutation({
      url: "/api/check-ins",
      method: "POST",
      body: rawBody,
      tempId,
      label: "Daily pulse",
    });
    return jsonResponse({ id: tempId, checkIn, offlineQueued: true }, 201);
  }

  if (pathname.startsWith("/api/check-ins/") && method === "DELETE") {
    const id = decodeURIComponent(pathname.slice("/api/check-ins/".length));
    const cached =
      (getCachedGet("/api/check-ins") as { checkIns?: Record<string, unknown>[] }) || {};
    const checkIns = (Array.isArray(cached.checkIns) ? cached.checkIns : []).filter(
      (c) => String(c.id) !== id
    );
    saveCachedGet("/api/check-ins", { checkIns });
    saveCachedGet("/api/check-ins?limit=3", { checkIns: checkIns.slice(0, 3) });
    enqueueMutation({
      url: pathname,
      method: "DELETE",
      body: null,
      label: "Delete check-in",
    });
    return jsonResponse({ deleted: true, id }, 200);
  }

  // 4. Weekly Check-in (Assessments)
  if (pathname === "/api/assessments" && method === "POST") {
    const tempId = `offline-assess-${Date.now()}`;
    const attempt = {
      id: tempId,
      createdAt: now,
      overallScore: Number(body.overallScore ?? 0),
      dimensionScores: body.dimensionScores || {},
      answers: body.answers || {},
      archetypeId: String(body.archetypeId || ""),
      archetypeName: String(body.archetypeName || ""),
    };
    const cached =
      (getCachedGet("/api/assessments") as { attempts?: Record<string, unknown>[] }) || {};
    const attempts = [attempt, ...(Array.isArray(cached.attempts) ? cached.attempts : [])];
    saveCachedGet("/api/assessments", { attempts });
    enqueueMutation({
      url: "/api/assessments",
      method: "POST",
      body: rawBody,
      tempId,
      label: "Weekly check-in",
    });
    return jsonResponse({ attempt, attempts }, 201);
  }

  // 5. Practice session saves & feelings (exclude AI custom scenario generation)
  if (pathname === "/api/practice" && method === "POST" && body.action !== "generate") {
    const tempId = `offline-practice-${Date.now()}`;
    const session = {
      id: tempId,
      scenarioId: String(body.scenarioId || "unknown"),
      scenarioTitle: String(body.scenarioTitle || "Practice"),
      dimension: String(body.dimension || "non_reactive"),
      score: Number(body.score ?? 0),
      groundedChoices: Number(body.groundedChoices ?? 0),
      totalSteps: Number(body.totalSteps ?? 3),
      feeling: null,
      createdAt: now,
    };
    const cached =
      (getCachedGet("/api/practice") as {
        sessions?: Record<string, unknown>[];
        customScenarios?: unknown[];
      }) || {};
    const sessions = [session, ...(Array.isArray(cached.sessions) ? cached.sessions : [])];
    saveCachedGet("/api/practice", {
      sessions,
      customScenarios: cached.customScenarios || [],
    });
    enqueueMutation({
      url: "/api/practice",
      method: "POST",
      body: rawBody,
      tempId,
      label: "Practice session",
    });
    return jsonResponse({ id: tempId, sessions }, 201);
  }

  if (pathname === "/api/practice" && method === "PATCH") {
    const cached =
      (getCachedGet("/api/practice") as {
        sessions?: Record<string, unknown>[];
        customScenarios?: unknown[];
      }) || {};
    const sessions = (Array.isArray(cached.sessions) ? cached.sessions : []).map((s) =>
      String(s.id) === String(body.id) ? { ...s, feeling: body.feeling } : s
    );
    saveCachedGet("/api/practice", {
      sessions,
      customScenarios: cached.customScenarios || [],
    });
    enqueueMutation({
      url: "/api/practice",
      method: "PATCH",
      body: rawBody,
      label: "Practice reflection",
    });
    return jsonResponse({ id: body.id, feeling: body.feeling, sessions }, 200);
  }

  // 6. 20 Markers updates
  if (pathname === "/api/markers" && method === "PATCH") {
    const cached = (getCachedGet("/api/markers") as { markers?: Record<string, unknown>[] }) || {};
    const markers = (Array.isArray(cached.markers) ? cached.markers : []).map((m) =>
      Number(m.id) === Number(body.id)
        ? { ...m, status: body.status ?? m.status, notes: body.notes ?? m.notes }
        : m
    );
    saveCachedGet("/api/markers", { ...cached, markers });
    enqueueMutation({
      url: "/api/markers",
      method: "PATCH",
      body: rawBody,
      label: "Marker update",
    });
    return jsonResponse({ ok: true, markers }, 200);
  }

  // 7. Patterns reorder (PATCH /api/soft-spots)
  if (pathname === "/api/soft-spots" && method === "PATCH" && Array.isArray(body.orderedIds)) {
    const cached =
      (getCachedGet("/api/soft-spots") as { softSpots?: Record<string, unknown>[] }) || {};
    const list = Array.isArray(cached.softSpots) ? [...cached.softSpots] : [];
    const order = new Map((body.orderedIds as string[]).map((id, idx) => [id, idx]));
    list.sort((a, b) => (order.get(String(a.id)) ?? 999) - (order.get(String(b.id)) ?? 999));
    saveCachedGet("/api/soft-spots", { softSpots: list });
    enqueueMutation({
      url: "/api/soft-spots",
      method: "PATCH",
      body: rawBody,
      label: "Pattern order",
    });
    return jsonResponse({ ok: true, softSpots: list }, 200);
  }

  // 8. Epiphanies & Timeless Library
  if (pathname === "/api/epiphanies" && method === "POST") {
    const cached =
      (getCachedGet("/api/epiphanies") as {
        epiphanies?: Record<string, unknown>[];
        libraryState?: {
          unlockedIds?: string[];
          lastDailyTurnDate?: string | null;
          browseAll?: boolean;
        };
        activityCounts?: Record<string, number>;
      }) || {};
    const action = typeof body.action === "string" ? body.action : "create";
    const lib = {
      unlockedIds: Array.isArray(cached.libraryState?.unlockedIds)
        ? [...cached.libraryState!.unlockedIds!]
        : [],
      lastDailyTurnDate: cached.libraryState?.lastDailyTurnDate ?? null,
      browseAll: Boolean(cached.libraryState?.browseAll),
    };

    if (action === "unlock_card" && typeof body.cardId === "string") {
      if (!lib.unlockedIds.includes(body.cardId)) lib.unlockedIds.push(body.cardId);
      if (body.markDailyTurn) lib.lastDailyTurnDate = today;
      const next = { ...cached, libraryState: lib };
      saveCachedGet("/api/epiphanies", next);
      enqueueMutation({
        url: "/api/epiphanies",
        method: "POST",
        body: rawBody,
        label: "Unlock epiphany card",
      });
      return jsonResponse({ ok: true, libraryState: lib }, 200);
    }

    if (action === "toggle_browse_all") {
      lib.browseAll = typeof body.browseAll === "boolean" ? body.browseAll : !lib.browseAll;
      const next = { ...cached, libraryState: lib };
      saveCachedGet("/api/epiphanies", next);
      enqueueMutation({
        url: "/api/epiphanies",
        method: "POST",
        body: rawBody,
        label: "Library view mode",
      });
      return jsonResponse({ ok: true, libraryState: lib }, 200);
    }

    const tempId = `offline-epiphany-${Date.now()}`;
    const epiphany = {
      id: tempId,
      insight: String(body.insight || "").trim(),
      context: String(body.context || "").trim(),
      source: String(body.source || "").trim(),
      theme: String(body.theme || "self_trust"),
      entryDate: String(body.entryDate || today),
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    const epiphanies = [epiphany, ...(Array.isArray(cached.epiphanies) ? cached.epiphanies : [])];
    const next = { ...cached, epiphanies, libraryState: lib };
    saveCachedGet("/api/epiphanies", next);
    enqueueMutation({
      url: "/api/epiphanies",
      method: "POST",
      body: rawBody,
      tempId,
      label: "Epiphany",
    });
    return jsonResponse({ epiphany, epiphanies }, 201);
  }

  if (pathname.startsWith("/api/epiphanies/") && (method === "PATCH" || method === "DELETE")) {
    const id = decodeURIComponent(pathname.slice("/api/epiphanies/".length));
    const cached =
      (getCachedGet("/api/epiphanies") as { epiphanies?: Record<string, unknown>[] }) || {};
    let epiphanies = Array.isArray(cached.epiphanies) ? [...cached.epiphanies] : [];
    if (method === "DELETE") {
      epiphanies = epiphanies.filter((e) => String(e.id) !== id);
    } else {
      epiphanies = epiphanies.map((e) => {
        if (String(e.id) !== id) return e;
        if (body.action === "toggle_pin") return { ...e, pinned: !e.pinned, updatedAt: now };
        return {
          ...e,
          ...(body.insight !== undefined ? { insight: body.insight } : {}),
          ...(body.context !== undefined ? { context: body.context } : {}),
          ...(body.source !== undefined ? { source: body.source } : {}),
          ...(body.theme !== undefined ? { theme: body.theme } : {}),
          updatedAt: now,
        };
      });
    }
    saveCachedGet("/api/epiphanies", { ...cached, epiphanies });
    enqueueMutation({
      url: pathname,
      method,
      body: rawBody,
      label: method === "DELETE" ? "Delete epiphany" : "Update epiphany",
    });
    return jsonResponse({ ok: true, id, epiphanies }, 200);
  }

  // 9. LoveOurselves profile & data mutations (queued so couples progress syncs when back)
  if (pathname === "/api/couples/profile" && method === "PATCH") {
    enqueueMutation({
      url: "/api/couples/profile",
      method: "PATCH",
      body: rawBody,
      label: "Partner names",
    });
    return jsonResponse({ ok: true, offlineQueued: true }, 200);
  }

  if (pathname === "/api/couples/data" && (method === "POST" || method === "PATCH" || method === "DELETE")) {
    enqueueMutation({
      url: "/api/couples/data",
      method,
      body: rawBody,
      label: "LoveOurselves update",
    });
    // Return 503-free offline marker so couplesStore applies its local fallback snapshot cleanly
    return jsonResponse({ offlineQueued: true }, 202);
  }

  if (pathname === "/api/couples/spaces" && (method === "POST" || method === "DELETE")) {
    enqueueMutation({
      url: pathname,
      method,
      body: rawBody,
      label: "LoveOurselves spaces update",
    });
    return jsonResponse({ offlineQueued: true }, 202);
  }

  // Anything else requires the live local server (Ollama Talk, Whisper STT, Kokoro TTS, etc.)
  return jsonResponse(
    {
      error:
        "Local Mac server is paused right now. Start the server (or tap Troubleshoot above) to use local AI, voice, or media features.",
      offline: true,
    },
    503
  );
}

function isAiOnlyRequest(pathname: string, method: string, rawBody: string | null): boolean {
  if (pathname.startsWith("/api/tts") || pathname.startsWith("/api/stt")) return true;
  if (pathname.startsWith("/api/system/update")) return true;
  if ((pathname === "/api/talk" || pathname === "/api/couples/talk") && method === "POST") return true;
  if (pathname === "/api/reviews" && method === "POST") return true;
  if (pathname === "/api/practice" && method === "POST" && rawBody?.includes('"generate"')) {
    return true;
  }
  return false;
}

// ---------- Health Probe & Auto-Sync Queue Replay ----------

async function probeServerHealth(): Promise<boolean> {
  if (typeof window === "undefined" || isWebMode() || !rawFetch) return true;
  lastProbeMs = Date.now();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2800);
  try {
    const res = await rawFetch("/api/health", {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
      headers: { [BYPASS_HEADER]: "1" },
    });
    clearTimeout(timeout);
    if (res.ok) {
      const wasOffline = state.status === "offline";
      setState({
        status: "online",
        lastCheckedAt: new Date().toISOString(),
        lastFailureReason: null,
      });
      if (wasOffline || readQueue().length > 0) {
        void flushOfflineQueue();
      }
      return true;
    }
    setState({
      status: "offline",
      lastCheckedAt: new Date().toISOString(),
      lastFailureReason: `Server returned HTTP ${res.status}`,
    });
    return false;
  } catch (err) {
    clearTimeout(timeout);
    setState({
      status: "offline",
      lastCheckedAt: new Date().toISOString(),
      lastFailureReason:
        err instanceof DOMException && err.name === "AbortError"
          ? "Local server did not respond in time"
          : "Could not reach http://127.0.0.1:3434",
    });
    return false;
  }
}

export async function retryLocalServer(): Promise<boolean> {
  if (isWebMode()) return true;
  setState({ status: "checking" });
  return probeServerHealth();
}

export async function flushOfflineQueue(): Promise<number> {
  if (typeof window === "undefined" || isWebMode() || !rawFetch || state.syncing) return 0;
  const queue = readQueue();
  if (queue.length === 0) return 0;

  setState({ syncing: true });
  const idMap = new Map<string, string>();
  const remaining: QueuedMutation[] = [];
  let synced = 0;

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    // Replace any offline temp IDs in URL or JSON body with real server IDs created earlier in this flush
    let resolvedUrl = item.url;
    let resolvedBody = item.body;
    for (const [tempId, realId] of idMap.entries()) {
      if (resolvedUrl.includes(tempId)) {
        resolvedUrl = resolvedUrl.replace(tempId, realId);
      }
      if (resolvedBody && resolvedBody.includes(tempId)) {
        resolvedBody = resolvedBody.replaceAll(tempId, realId);
      }
    }

    try {
      const res = await rawFetch(resolvedUrl, {
        method: item.method,
        headers: {
          ...(resolvedBody ? { "Content-Type": "application/json" } : {}),
          [BYPASS_HEADER]: "1",
        },
        body: resolvedBody ?? undefined,
      });

      if (!res.ok) {
        // If server went away mid-flush, stop and preserve remaining queue
        if (res.status >= 500) {
          remaining.push(...queue.slice(i));
          break;
        }
        // 4xx (e.g. already deleted): drop silently so queue doesn't jam forever
        continue;
      }

      synced++;
      if (item.tempId) {
        try {
          const data = (await res.json()) as Record<string, unknown>;
          const realId =
            (typeof data.id === "string" && data.id) ||
            (typeof (data.win as { id?: string } | undefined)?.id === "string" &&
              (data.win as { id: string }).id) ||
            (typeof (data.softSpot as { id?: string } | undefined)?.id === "string" &&
              (data.softSpot as { id: string }).id) ||
            (typeof (data.attempt as { id?: string } | undefined)?.id === "string" &&
              (data.attempt as { id: string }).id) ||
            (typeof (data.epiphany as { id?: string } | undefined)?.id === "string" &&
              (data.epiphany as { id: string }).id) ||
            "";
          if (realId) idMap.set(item.tempId, realId);
        } catch {
          // ignore non-json responses
        }
      }
    } catch {
      remaining.push(...queue.slice(i));
      setState({ status: "offline", syncing: false });
      writeQueue(remaining);
      return synced;
    }
  }

  writeQueue(remaining);
  setState({
    syncing: false,
    ...(synced > 0 ? { lastSyncedCount: synced } : {}),
  });

  if (synced > 0) {
    if (syncBannerTimer) clearTimeout(syncBannerTimer);
    syncBannerTimer = setTimeout(() => {
      setState({ lastSyncedCount: 0 });
    }, 5500);
    window.dispatchEvent(new CustomEvent("lovemyself:synced", { detail: { synced } }));
  }

  return synced;
}

function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function startHeartbeat() {
  if (heartbeatTimer || typeof window === "undefined") return;
  heartbeatTimer = setInterval(() => {
    if (document.visibilityState === "hidden") return;
    if (state.status === "offline" || state.pendingCount > 0) {
      void probeServerHealth();
    } else {
      stopHeartbeat();
    }
  }, 6000);
}

const inFlightGets = new Map<string, Promise<Response>>();

// ---------- Service Worker + Fetch Interceptor Bootstrap ----------

export function installOfflineResilience() {
  if (typeof window === "undefined" || installed) return;
  installed = true;

  // Register offline app-shell Service Worker in BOTH local & web modes
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => setState({ swRegistered: true }))
      .catch(() => {});
  }

  if (isWebMode()) return;

  rawFetch = window.fetch.bind(window);
  setState({ pendingCount: readQueue().length });

  // Intercept same-origin /api/* fetches for transparent offline cache & sync queue
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (!rawFetch) return fetch(input, init);

    const reqUrlStr =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(reqUrlStr, window.location.origin);
    } catch {
      return rawFetch(input, init);
    }

    // Only wrap same-origin /api/* routes
    if (parsedUrl.origin !== window.location.origin || !parsedUrl.pathname.startsWith("/api/")) {
      return rawFetch(input, init);
    }

    // Bypass internal health probes & queue replay
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    if (headers.get(BYPASS_HEADER) === "1") {
      return rawFetch(input, init);
    }

    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const cacheKey = `${parsedUrl.pathname}${parsedUrl.search}`;
    const isMultipart = init?.body instanceof FormData;
    const rawBody =
      typeof init?.body === "string" ? init.body : null;

    // Fast-path when already known offline: respond instantly without hanging sockets
    if (state.status === "offline" && parsedUrl.pathname !== "/api/health") {
      if (Date.now() - lastProbeMs > 5000) {
        void probeServerHealth();
      }
      if (method === "GET") {
        const cached = getCachedGet(cacheKey);
        return jsonResponse(cached ?? fallbackPayloadForGet(parsedUrl.pathname), 200);
      }
      if (!isMultipart && (method === "POST" || method === "PATCH" || method === "DELETE")) {
        return handleOfflineMutation(parsedUrl.pathname, method, rawBody);
      }
      return jsonResponse(
        {
          error:
            "Local Mac server is paused. Save text-only pulses offline, or restart the server to record audio/video.",
          offline: true,
        },
        503
      );
    }

    // Coalesce concurrent identical cacheable GETs (e.g. AppShell + ScorecardView both hitting /api/analytics)
    const canDedupeGet =
      method === "GET" &&
      !init?.signal &&
      isCacheableGetPath(parsedUrl.pathname) &&
      !parsedUrl.searchParams.has("fresh");

    if (canDedupeGet) {
      const existing = inFlightGets.get(cacheKey);
      if (existing) {
        const shared = await existing;
        return shared.clone();
      }
    }

    // Online attempt with smart timeout so dead sockets never freeze UI
    const longRunning =
      isAiOnlyRequest(parsedUrl.pathname, method, rawBody) ||
      parsedUrl.pathname.startsWith("/api/sovereignty/export") ||
      isMultipart;

    const executeRequest = async (): Promise<Response> => {
      const controller = !init?.signal && !longRunning ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;

      try {
        const res = await rawFetch!(input, {
          ...init,
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (timer) clearTimeout(timer);

        if (state.status !== "online") {
          setState({ status: "online", lastFailureReason: null });
          if (readQueue().length > 0) {
            void flushOfflineQueue();
          } else {
            stopHeartbeat();
          }
        }

        // Quietly snapshot successful JSON GET responses into local cache
        if (method === "GET" && res.ok && isCacheableGetPath(parsedUrl.pathname)) {
          const ct = res.headers.get("content-type") || "";
          if (ct.includes("application/json")) {
            res
              .clone()
              .json()
              .then((data) => saveCachedGet(cacheKey, data))
              .catch(() => {});
          }
        }

        // Notify Private Cloud Sync after successful local mutations (excluding sync endpoints)
        if (
          res.ok &&
          (method === "POST" || method === "PATCH" || method === "PUT" || method === "DELETE") &&
          !parsedUrl.pathname.startsWith("/api/sync/") &&
          !parsedUrl.pathname.startsWith("/api/sovereignty/sync")
        ) {
          if (method === "DELETE") {
            const path = parsedUrl.pathname;
            const idParam = parsedUrl.searchParams.get("id");
            const entityParam = parsedUrl.searchParams.get("entity");
            let col: SyncTombstoneCollection | null = null;
            let delId: string | null = idParam;
            if (path.startsWith("/api/check-ins/")) {
              col = "checkIns";
              delId = path.split("/").pop() || null;
            } else if (path.startsWith("/api/wins/")) {
              col = "wins";
              delId = path.split("/").pop() || null;
            } else if (path.startsWith("/api/epiphanies/")) {
              col = "epiphanies";
              delId = path.split("/").pop() || null;
            } else if (path.startsWith("/api/soft-spots/")) {
              col = "patterns";
              delId = path.split("/").pop() || null;
            } else if (path === "/api/connections" && idParam) {
              col = entityParam === "bookmark" ? "bookmarks" : "connections";
            }
            if (col && delId) {
              recordSyncTombstone(col, delId);
            }
          }
          emitLocalMutation();
        }

        return res;
      } catch (err) {
        if (timer) clearTimeout(timer);

        // Respect caller-initiated abort (e.g. clicking Stop in /talk)
        if (init?.signal?.aborted) {
          throw err;
        }

        setState({
          status: "offline",
          lastCheckedAt: new Date().toISOString(),
          lastFailureReason: "Local server on port 3434 is unreachable",
        });
        startHeartbeat();

        if (method === "GET") {
          const cached = getCachedGet(cacheKey);
          return jsonResponse(cached ?? fallbackPayloadForGet(parsedUrl.pathname), 200);
        }

        if (!isMultipart && (method === "POST" || method === "PATCH" || method === "DELETE")) {
          return handleOfflineMutation(parsedUrl.pathname, method, rawBody);
        }

        return jsonResponse(
          {
            error:
              "Local Mac server is paused right now. Restart it to record audio/video or use local AI.",
            offline: true,
          },
          503
        );
      }
    };

    if (canDedupeGet) {
      const promise = executeRequest().finally(() => {
        inFlightGets.delete(cacheKey);
      });
      inFlightGets.set(cacheKey, promise);
      const shared = await promise;
      return shared.clone();
    }

    return executeRequest();
  };

  window.addEventListener("online", () => void probeServerHealth());
  window.addEventListener("focus", () => {
    if (state.status === "offline" || state.pendingCount > 0) {
      void probeServerHealth();
    }
  });

  // Only start heartbeat or probe if queued items exist
  if (readQueue().length > 0) {
    startHeartbeat();
    void probeServerHealth();
  }
}
