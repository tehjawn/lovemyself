"use client";

import { getPersonalNames, savePersonalNames, type PersonalNames } from "@/lib/appSpace";
import {
  collectWebCouplesSpacesForSync,
  loadCouplesData,
  mergeWebCouplesSpacesFromSync,
} from "@/lib/couplesStore";
import { mergeSyncTombstones, readSyncTombstones } from "@/lib/syncEvents";
import {
  isWebMode,
  webListAssessments,
  webListBookmarks,
  webListCheckIns,
  webListConnections,
  webListEpiphanies,
  webListPractice,
  webListSoftSpots,
  webListWins,
} from "@/lib/webStore";
import type { AssessmentAttempt } from "@/modules/assessment/types";
import {
  loadAppendixReviews,
  mergeAppendixReviews,
  saveAppendixReviews,
  type AppendixReviewsState,
} from "@/modules/appendix/reviewStorage";
import type { CanvasDocument } from "@/modules/canvas/types";
import type { CouplesDataBundle, CouplesSpaceSyncBundle } from "@/modules/couples/types";
import {
  loadFlashcardsState,
  mergeFlashcardsStates,
  saveFlashcardsState,
  type FlashcardsState,
} from "@/modules/flashcards/storage";
import {
  loadYearbookStore,
  mergeYearbookStores,
  saveYearbookStore,
} from "@/modules/yearbook/storage";
import type { YearbookStore } from "@/modules/yearbook/types";
import type { PracticeSessionRecord } from "@/modules/practice/types";
import type {
  CareConnectionRecord,
  CheckInRecord,
  EpiphanyRecord,
  ResourceBookmarkRecord,
  SmallWinRecord,
  SoftSpotRecord,
} from "@/types/mirror";

const CANVAS_LOCAL_STORAGE_KEY = "lovemyself_mind_canvas_v1";

export interface SyncPayload {
  version: 1;
  exportedAt: string;
  sourceRuntime: "local" | "web";
  personalNames: PersonalNames;
  myself: {
    checkIns: CheckInRecord[];
    assessments: AssessmentAttempt[];
    wins: SmallWinRecord[];
    epiphanies?: EpiphanyRecord[];
    patterns: SoftSpotRecord[];
    practiceSessions: PracticeSessionRecord[];
    connections?: CareConnectionRecord[];
    bookmarks?: ResourceBookmarkRecord[];
    mindCanvas?: CanvasDocument | null;
    flashcards?: FlashcardsState | null;
    appendixReviews?: AppendixReviewsState | null;
    yearbook?: YearbookStore | null;
  };
  ourselves: CouplesDataBundle;
  ourselvesSpaces?: CouplesSpaceSyncBundle[];
  ourselvesHidden?: boolean;
  tombstones?: Record<string, string>;
}

export interface SyncMergeCounts {
  checkIns: number;
  assessments: number;
  wins: number;
  epiphanies: number;
  patterns: number;
  practiceSessions: number;
  connections?: number;
  bookmarks?: number;
  mindCanvasUpdated?: boolean;
  flashcardsUpdated?: boolean;
  appendixReviewsUpdated?: boolean;
  yearbookUpdated?: boolean;
  couplesPulses: number;
  couplesAssessments: number;
  couplesAppreciations: number;
  couplesLoops: number;
  couplesPassReveals: number;
  couplesPractice: number;
}

interface EncryptedEnvelope {
  app: "lovemyself";
  version: 1;
  kdf: "PBKDF2-SHA256";
  iterations: number;
  cipher: "AES-256-GCM";
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  createdAt: string;
}

const PBKDF2_ITERATIONS = 210_000;
const MIN_PBKDF2_ITERATIONS = 100_000;
const MAX_PBKDF2_ITERATIONS = 1_000_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptSyncPayload(
  payload: SyncPayload,
  passphrase: string
): Promise<string> {
  if (!passphrase || passphrase.length < 8) {
    throw new Error("Please use a passphrase of at least 8 characters for strong encryption.");
  }
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);

  const envelope: EncryptedEnvelope = {
    app: "lovemyself",
    version: 1,
    kdf: "PBKDF2-SHA256",
    iterations: PBKDF2_ITERATIONS,
    cipher: "AES-256-GCM",
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(encrypted)),
    createdAt: new Date().toISOString(),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptSyncPayload(
  rawText: string,
  passphrase: string
): Promise<SyncPayload> {
  let envelope: Partial<EncryptedEnvelope>;
  try {
    envelope = JSON.parse(rawText) as Partial<EncryptedEnvelope>;
  } catch {
    throw new Error("This doesn't look like a valid .lovemyself encrypted file.");
  }

  if (
    envelope.app !== "lovemyself" ||
    envelope.cipher !== "AES-256-GCM" ||
    !envelope.saltB64 ||
    !envelope.ivB64 ||
    !envelope.ciphertextB64
  ) {
    throw new Error("Unsupported or unrecognized .lovemyself file format.");
  }

  const salt = base64ToBytes(envelope.saltB64);
  const iv = base64ToBytes(envelope.ivB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);
  const iterations = Number(envelope.iterations) || PBKDF2_ITERATIONS;
  if (
    !Number.isFinite(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    throw new Error("Encrypted file has unsupported key derivation parameters.");
  }

  try {
    const key = await deriveAesKey(passphrase, salt, iterations);
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    const jsonText = new TextDecoder().decode(decrypted);
    const parsed = JSON.parse(jsonText) as SyncPayload;
    if (!parsed || parsed.version !== 1 || !parsed.myself) {
      throw new Error("Decrypted file is missing expected LoveMyself sections.");
    }
    return parsed;
  } catch (err) {
    if (err instanceof Error && err.message.includes("missing expected")) {
      throw err;
    }
    throw new Error("Wrong passphrase or the encrypted file was modified.");
  }
}

function readLocalCanvasForSync(): CanvasDocument | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CANVAS_LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CanvasDocument>;
    if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return null;
    }
    return {
      version: 1,
      nodes: parsed.nodes,
      edges: parsed.edges,
      viewport: parsed.viewport || { x: 0, y: 0, zoom: 1 },
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function collectSyncPayloadForCurrentRuntime(): Promise<SyncPayload> {
  const tombstones = readSyncTombstones();
  const localFlashcards = loadFlashcardsState();
  const localAppendixReviews = loadAppendixReviews();
  const localYearbook = loadYearbookStore();

  if (!isWebMode()) {
    const res = await fetch("/api/sovereignty/sync", {
      cache: "no-store",
      headers: { "x-lovemyself-bypass-offline": "1" },
    });
    if (!res.ok) {
      throw new Error("Could not read local vault for encrypted sync.");
    }
    const payload = (await res.json()) as SyncPayload;
    return {
      ...payload,
      myself: {
        ...payload.myself,
        flashcards: localFlashcards,
        appendixReviews: localAppendixReviews,
        yearbook: localYearbook,
      },
      tombstones: { ...(payload.tombstones || {}), ...tombstones },
    };
  }

  const ourselves = await loadCouplesData();
  const { spaces: ourselvesSpaces, ourselvesHidden } = collectWebCouplesSpacesForSync();
  const names = getPersonalNames();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    sourceRuntime: "web",
    personalNames: names,
    myself: {
      checkIns: webListCheckIns(500),
      assessments: webListAssessments(),
      wins: webListWins(),
      epiphanies: webListEpiphanies(),
      patterns: webListSoftSpots(),
      practiceSessions: webListPractice(),
      connections: webListConnections(),
      bookmarks: webListBookmarks(),
      mindCanvas: readLocalCanvasForSync(),
      flashcards: localFlashcards,
      appendixReviews: localAppendixReviews,
      yearbook: localYearbook,
    },
    ourselves,
    ourselvesSpaces,
    ourselvesHidden,
    tombstones,
  };
}

function isDeletedByTombstone(
  tombstones: Record<string, string>,
  collection: string,
  id: string,
  itemTimestamp?: string
): boolean {
  const deletedAt = tombstones[`${collection}:${id}`];
  if (!deletedAt) return false;
  if (!itemTimestamp) return true;
  return deletedAt >= itemTimestamp;
}

function mergeById<T extends { id: string }>(
  existing: T[],
  incoming: T[],
  tombstones: Record<string, string>,
  collection: string,
  pickWinner?: (curr: T, next: T) => T
): { merged: T[]; added: number } {
  const map = new Map<string, T>();
  for (const item of existing) {
    if (!item?.id) continue;
    const ts =
      (item as { updatedAt?: string; createdAt?: string }).updatedAt ||
      (item as { createdAt?: string }).createdAt;
    if (isDeletedByTombstone(tombstones, collection, item.id, ts)) continue;
    map.set(item.id, item);
  }

  let added = 0;
  for (const item of incoming) {
    if (!item?.id) continue;
    const ts =
      (item as { updatedAt?: string; createdAt?: string }).updatedAt ||
      (item as { createdAt?: string }).createdAt;
    if (isDeletedByTombstone(tombstones, collection, item.id, ts)) continue;
    const curr = map.get(item.id);
    if (!curr) {
      map.set(item.id, item);
      added++;
    } else if (pickWinner) {
      map.set(item.id, pickWinner(curr, item));
    }
  }

  return {
    merged: Array.from(map.values()),
    added,
  };
}

function pickFresherByUpdatedAt<T extends { updatedAt?: string; createdAt?: string }>(
  curr: T,
  next: T
): T {
  const currTs = curr.updatedAt || curr.createdAt || "";
  const nextTs = next.updatedAt || next.createdAt || "";
  return nextTs > currTs ? next : curr;
}

export async function mergeSyncPayloadIntoCurrentRuntime(
  payload: SyncPayload
): Promise<SyncMergeCounts> {
  const mergedTombstones = mergeSyncTombstones(payload.tombstones);

  if (payload.personalNames && (payload.personalNames.myName || payload.personalNames.partnerName)) {
    const curr = getPersonalNames();
    savePersonalNames({
      myName: curr.myName || payload.personalNames.myName || "",
      partnerName: curr.partnerName || payload.personalNames.partnerName || "",
    });
  }

  if (!isWebMode()) {
    const res = await fetch("/api/sovereignty/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-lovemyself-bypass-offline": "1",
      },
      body: JSON.stringify({
        ...payload,
        tombstones: mergedTombstones,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Could not merge encrypted snapshot into local vault.");
    }
    if (data.mindCanvas && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(CANVAS_LOCAL_STORAGE_KEY, JSON.stringify(data.mindCanvas));
      } catch {
        // ignore
      }
    }
    let flashcardsUpdated = false;
    if (payload.myself.flashcards && typeof window !== "undefined") {
      const { merged, changed } = mergeFlashcardsStates(
        loadFlashcardsState(),
        payload.myself.flashcards,
        mergedTombstones
      );
      if (changed) {
        saveFlashcardsState(merged, { silentSync: true });
        flashcardsUpdated = true;
      }
    }
    let appendixReviewsUpdated = false;
    if (payload.myself.appendixReviews && typeof window !== "undefined") {
      const { merged, changed } = mergeAppendixReviews(
        loadAppendixReviews(),
        payload.myself.appendixReviews
      );
      if (changed) {
        saveAppendixReviews(merged, { silentSync: true });
        appendixReviewsUpdated = true;
      }
    }
    let yearbookUpdated = false;
    if (payload.myself.yearbook && typeof window !== "undefined") {
      const { merged, changed } = mergeYearbookStores(
        loadYearbookStore(),
        payload.myself.yearbook
      );
      if (changed) {
        saveYearbookStore(merged, { silentSync: true });
        yearbookUpdated = true;
        for (const entry of Object.values(merged.entries)) {
          void fetch("/api/yearbook", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ entry }),
          }).catch(() => {});
        }
      }
    }
    return {
      ...(data.added as SyncMergeCounts),
      flashcardsUpdated,
      appendixReviewsUpdated,
      yearbookUpdated,
    };
  }

  const writeLocalIfChanged = (key: string, nextValue: string) => {
    if (window.localStorage.getItem(key) !== nextValue) {
      window.localStorage.setItem(key, nextValue);
    }
  };

  // Hosted web localStorage merge by ID + freshness + soft-delete tombstones
  const ci = mergeById(
    webListCheckIns(500),
    payload.myself.checkIns || [],
    mergedTombstones,
    "checkIns",
    pickFresherByUpdatedAt
  );
  ci.merged.sort(
    (a, b) => b.entryDate.localeCompare(a.entryDate) || b.createdAt.localeCompare(a.createdAt)
  );
  writeLocalIfChanged("lovemyself_checkins_v1", JSON.stringify(ci.merged));

  const as = mergeById(
    webListAssessments(),
    payload.myself.assessments || [],
    mergedTombstones,
    "assessments"
  );
  as.merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  writeLocalIfChanged("lovemyself_assessments_v1", JSON.stringify(as.merged));

  const wn = mergeById(
    webListWins(),
    payload.myself.wins || [],
    mergedTombstones,
    "wins"
  );
  wn.merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  writeLocalIfChanged("lovemyself_wins_v1", JSON.stringify(wn.merged));

  const ep = mergeById(
    webListEpiphanies(),
    payload.myself.epiphanies || [],
    mergedTombstones,
    "epiphanies",
    (curr, next) => ({
      ...curr,
      ...next,
      tendedCount: Math.max(curr.tendedCount ?? 0, next.tendedCount ?? 0),
      lastTendedAt:
        (next.lastTendedAt || "") > (curr.lastTendedAt || "")
          ? next.lastTendedAt
          : curr.lastTendedAt,
      pinned: Boolean(curr.pinned || next.pinned),
      archived: Boolean(curr.archived || next.archived),
    })
  );
  ep.merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  writeLocalIfChanged("lovemyself_epiphanies_v1", JSON.stringify(ep.merged));

  const pt = mergeById(
    webListSoftSpots(),
    payload.myself.patterns || [],
    mergedTombstones,
    "patterns",
    (curr, next) => {
      const winner = pickFresherByUpdatedAt(curr, next);
      return {
        ...winner,
        visitedCount: Math.max(curr.visitedCount || 0, next.visitedCount || 0),
        handledCount: Math.max(curr.handledCount || 0, next.handledCount || 0),
      };
    }
  );
  pt.merged.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  writeLocalIfChanged("lovemyself_soft_spots_v1", JSON.stringify(pt.merged));

  const pr = mergeById(
    webListPractice(),
    payload.myself.practiceSessions || [],
    mergedTombstones,
    "practiceSessions"
  );
  pr.merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  writeLocalIfChanged("lovemyself_practice_v1", JSON.stringify(pr.merged));

  const cn = mergeById(
    webListConnections(),
    payload.myself.connections || [],
    mergedTombstones,
    "connections",
    pickFresherByUpdatedAt
  );
  cn.merged.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  writeLocalIfChanged("lovemyself_connections_v1", JSON.stringify(cn.merged));

  const bm = mergeById(
    webListBookmarks(),
    payload.myself.bookmarks || [],
    mergedTombstones,
    "bookmarks",
    pickFresherByUpdatedAt
  );
  bm.merged.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  writeLocalIfChanged("lovemyself_bookmarks_v1", JSON.stringify(bm.merged));

  let mindCanvasUpdated = false;
  if (payload.myself.mindCanvas && Array.isArray(payload.myself.mindCanvas.nodes)) {
    const localCanvas = readLocalCanvasForSync();
    const localTs = localCanvas?.updatedAt || "";
    const incomingTs = payload.myself.mindCanvas.updatedAt || "";
    if (!localCanvas || incomingTs > localTs) {
      window.localStorage.setItem(
        CANVAS_LOCAL_STORAGE_KEY,
        JSON.stringify(payload.myself.mindCanvas)
      );
      mindCanvasUpdated = true;
    }
  }

  let flashcardsUpdated = false;
  if (payload.myself.flashcards) {
    const { merged, changed } = mergeFlashcardsStates(
      loadFlashcardsState(),
      payload.myself.flashcards,
      mergedTombstones
    );
    if (changed) {
      saveFlashcardsState(merged, { silentSync: true });
      flashcardsUpdated = true;
    }
  }

  let appendixReviewsUpdated = false;
  if (payload.myself.appendixReviews) {
    const { merged, changed } = mergeAppendixReviews(
      loadAppendixReviews(),
      payload.myself.appendixReviews
    );
    if (changed) {
      saveAppendixReviews(merged, { silentSync: true });
      appendixReviewsUpdated = true;
    }
  }

  let yearbookUpdated = false;
  if (payload.myself.yearbook) {
    const { merged, changed } = mergeYearbookStores(
      loadYearbookStore(),
      payload.myself.yearbook
    );
    if (changed) {
      saveYearbookStore(merged, { silentSync: true });
      yearbookUpdated = true;
    }
  }

  let cCounts = {
    couplesPulses: 0,
    couplesAssessments: 0,
    couplesAppreciations: 0,
    couplesLoops: 0,
    couplesPassReveals: 0,
    couplesPractice: 0,
  };

  if (Array.isArray(payload.ourselvesSpaces) && payload.ourselvesSpaces.length > 0) {
    cCounts = mergeWebCouplesSpacesFromSync(payload.ourselvesSpaces, mergedTombstones);
  } else if (payload.ourselves) {
    const now = new Date().toISOString();
    const sid = payload.ourselves.spaceId || "default";
    cCounts = mergeWebCouplesSpacesFromSync(
      [
        {
          space: payload.ourselves.space ?? {
            id: sid,
            partnerName:
              payload.ourselves.profile?.partnerName ||
              payload.personalNames?.partnerName ||
              "",
            label: "",
            status: "active",
            createdAt: now,
            archivedAt: null,
            updatedAt: now,
          },
          pulses: payload.ourselves.pulses || [],
          assessments: payload.ourselves.assessments || [],
          appreciations: payload.ourselves.appreciations || [],
          loops: payload.ourselves.loops || [],
          practiceSessions: payload.ourselves.practiceSessions || [],
          passReveals: payload.ourselves.passReveals || [],
        },
      ],
      mergedTombstones
    );
  }

  return {
    checkIns: ci.added,
    assessments: as.added,
    wins: wn.added,
    epiphanies: ep.added,
    patterns: pt.added,
    practiceSessions: pr.added,
    connections: cn.added,
    bookmarks: bm.added,
    mindCanvasUpdated,
    flashcardsUpdated,
    appendixReviewsUpdated,
    yearbookUpdated,
    ...cCounts,
  };
}

function stableBackupId(prefix: string, seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${prefix}-${(h >>> 0).toString(36)}`;
}

/**
 * Restores a plain JSON backup exported from either Web mode (`webBuildExport("json")`)
 * or Local Mac mode (`/api/sovereignty/export?format=json`), or an unencrypted SyncPayload.
 * Merges non-destructively into the current runtime (never overwrites newer entries).
 */
export async function importPlainJsonBackup(rawText: string): Promise<SyncMergeCounts> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new Error("This file is not valid JSON. Please choose a LoveMyself .json backup file.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Backup file is empty or unreadable.");
  }

  if (parsed.cipher === "AES-256-GCM" && parsed.ciphertextB64) {
    throw new Error(
      "This is an encrypted .mirror-sync file. Import it under Privacy & Sync -> Encrypted Backup instead."
    );
  }

  // Case 1: Full SyncPayload shape
  if (parsed.version === 1 && parsed.myself && typeof parsed.myself === "object") {
    return mergeSyncPayloadIntoCurrentRuntime(parsed as unknown as SyncPayload);
  }

  const hasRecognizedBackupField = [
    "checkIns",
    "assessments",
    "wins",
    "epiphanies",
    "softSpots",
    "patterns",
    "practice",
    "practiceSessions",
    "connections",
    "bookmarks",
    "yearbook",
    "ourselvesSpaces",
  ].some((k) => Array.isArray(parsed[k]) || (parsed[k] && typeof parsed[k] === "object"));

  if (!hasRecognizedBackupField) {
    throw new Error(
      "No LoveMyself entries were found in this JSON file. Please pick a backup exported from Settings."
    );
  }

  const now = new Date().toISOString();
  const rawCheckIns = Array.isArray(parsed.checkIns) ? (parsed.checkIns as CheckInRecord[]) : [];
  const rawAssessments = Array.isArray(parsed.assessments)
    ? (parsed.assessments as AssessmentAttempt[])
    : [];
  const rawPractice = Array.isArray(parsed.practice)
    ? (parsed.practice as PracticeSessionRecord[])
    : Array.isArray(parsed.practiceSessions)
      ? (parsed.practiceSessions as PracticeSessionRecord[])
      : [];
  const rawConnections = Array.isArray(parsed.connections)
    ? (parsed.connections as CareConnectionRecord[])
    : [];
  const rawBookmarks = Array.isArray(parsed.bookmarks)
    ? (parsed.bookmarks as ResourceBookmarkRecord[])
    : [];

  const rawWins = Array.isArray(parsed.wins) ? (parsed.wins as Record<string, unknown>[]) : [];
  const normalizedWins: SmallWinRecord[] = rawWins
    .filter((w) => w && typeof w.title === "string" && w.title.trim())
    .map((w) => {
      const winDate = typeof w.winDate === "string" && w.winDate ? w.winDate : now.slice(0, 10);
      const title = String(w.title).trim();
      const note = typeof w.note === "string" ? w.note : "";
      const createdAt = typeof w.createdAt === "string" && w.createdAt ? w.createdAt : `${winDate}T12:00:00.000Z`;
      return {
        id: typeof w.id === "string" && w.id ? w.id : stableBackupId("imp-win", `${winDate}|${title}|${note}`),
        title,
        note,
        sticker: (typeof w.sticker === "string" && w.sticker ? w.sticker : "daisy") as SmallWinRecord["sticker"],
        winDate,
        pinned: Boolean(w.pinned),
        createdAt,
      };
    });

  const rawEpiphanies = Array.isArray(parsed.epiphanies)
    ? (parsed.epiphanies as Record<string, unknown>[])
    : [];
  const normalizedEpiphanies: EpiphanyRecord[] = rawEpiphanies
    .filter((e) => e && typeof e.insight === "string" && e.insight.trim())
    .map((e) => {
      const entryDate =
        typeof e.entryDate === "string" && e.entryDate ? e.entryDate : now.slice(0, 10);
      const insight = String(e.insight).trim();
      const context = typeof e.context === "string" ? e.context : "";
      const createdAt =
        typeof e.createdAt === "string" && e.createdAt ? e.createdAt : `${entryDate}T12:00:00.000Z`;
      return {
        id:
          typeof e.id === "string" && e.id
            ? e.id
            : stableBackupId("imp-epi", `${entryDate}|${insight}|${context}`),
        insight,
        context,
        theme: (typeof e.theme === "string" && e.theme ? e.theme : "perspective") as EpiphanyRecord["theme"],
        sourceAuthor: typeof e.sourceAuthor === "string" ? e.sourceAuthor : null,
        sourceLibraryId: typeof e.sourceLibraryId === "string" ? e.sourceLibraryId : null,
        entryDate,
        pinned: Boolean(e.pinned),
        archived: Boolean(e.archived),
        tendedCount: typeof e.tendedCount === "number" ? e.tendedCount : 0,
        lastTendedAt: typeof e.lastTendedAt === "string" ? e.lastTendedAt : null,
        createdAt,
      };
    });

  const rawPatterns = Array.isArray(parsed.softSpots)
    ? (parsed.softSpots as Record<string, unknown>[])
    : Array.isArray(parsed.patterns)
      ? (parsed.patterns as Record<string, unknown>[])
      : [];
  const normalizedPatterns: SoftSpotRecord[] = rawPatterns
    .filter((p) => p && typeof p.title === "string" && p.title.trim())
    .map((p) => {
      const title = String(p.title).trim();
      const createdAt = typeof p.createdAt === "string" && p.createdAt ? p.createdAt : now;
      const updatedAt = typeof p.updatedAt === "string" && p.updatedAt ? p.updatedAt : createdAt;
      return {
        id: typeof p.id === "string" && p.id ? p.id : stableBackupId("imp-pat", title.toLowerCase()),
        title,
        emblem: (typeof p.emblem === "string" && p.emblem ? p.emblem : "pebble") as SoftSpotRecord["emblem"],
        stage: (typeof p.stage === "string" && p.stage ? p.stage : "tender") as SoftSpotRecord["stage"],
        protecting: typeof p.protecting === "string" ? p.protecting : "",
        gentleAnchor: typeof p.gentleAnchor === "string" ? p.gentleAnchor : "",
        bodyCues: Array.isArray(p.bodyCues) ? p.bodyCues.map(String) : [],
        oldReflexes: Array.isArray(p.oldReflexes) ? p.oldReflexes.map(String) : [],
        dimension: typeof p.dimension === "string" ? p.dimension : null,
        visitedCount: typeof p.visitedCount === "number" ? p.visitedCount : 0,
        handledCount: typeof p.handledCount === "number" ? p.handledCount : 0,
        lastVisitedAt: typeof p.lastVisitedAt === "string" ? p.lastVisitedAt : null,
        lastHandledAt: typeof p.lastHandledAt === "string" ? p.lastHandledAt : null,
        createdAt,
        updatedAt,
      };
    });

  const currentCouples = await loadCouplesData();
  const payload: SyncPayload = {
    version: 1,
    exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : now,
    sourceRuntime: isWebMode() ? "web" : "local",
    personalNames: getPersonalNames(),
    myself: {
      checkIns: rawCheckIns,
      assessments: rawAssessments,
      wins: normalizedWins,
      epiphanies: normalizedEpiphanies,
      patterns: normalizedPatterns,
      practiceSessions: rawPractice,
      connections: rawConnections,
      bookmarks: rawBookmarks,
      yearbook:
        parsed.yearbook && typeof parsed.yearbook === "object"
          ? (parsed.yearbook as YearbookStore)
          : undefined,
    },
    ourselves: currentCouples,
    ourselvesSpaces: Array.isArray(parsed.ourselvesSpaces)
      ? (parsed.ourselvesSpaces as CouplesSpaceSyncBundle[])
      : undefined,
  };

  return mergeSyncPayloadIntoCurrentRuntime(payload);
}
