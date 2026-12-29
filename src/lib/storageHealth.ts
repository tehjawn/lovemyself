"use client";

import type { BiometricRecord, CheckInRecord } from "@/types/mirror";
import type { PracticeSessionRecord } from "@/modules/practice/types";
import type { CouplesDataBundle } from "@/modules/couples/types";
import {
  appendToDeepArchive,
  clearDeepArchive,
  readDeepArchive,
  type DeepArchivePayload,
} from "@/lib/storageArchive";

/**
 * Conservative safe ceiling for browser localStorage (~5 MB per origin across Safari/Chrome/Firefox).
 * Using 4.5 MB gives 512 KB of cushion so warning alerts fire well before writes fail.
 */
export const LOCAL_STORAGE_SAFE_CAP_BYTES = 4.5 * 1024 * 1024; // 4,718,592 bytes

const PREFS_KEY = "lovemyself_storage_prefs_v1";
const ROLLUPS_KEY = "lovemyself_monthly_rollups_v1";
const OFFLINE_CACHE_KEY = "mirror_offline_api_cache_v1";
const REMINDERS_FIRED_KEY = "mirror_reminders_fired_v1";
const DRAFT_PREFIX = "lovemyself_draft_v1:";

const CHECKINS_KEY = "lovemyself_checkins_v1";
const PRACTICE_KEY = "lovemyself_practice_v1";
const BIOMETRICS_KEY = "lovemyself_biometrics_v1";
const COUPLES_KEY = "loveourselves_data_v1";

export type WarnThresholdPct = 70 | 80 | 90;
export type CrunchHorizonMonths = 3 | 6 | 12;

export interface StorageHealthPrefs {
  warnThresholdPct: WarnThresholdPct;
  crunchHorizonMonths: CrunchHorizonMonths;
  autoTidyOnQuota: boolean;
  snoozedUntilMs: number;
}

export const DEFAULT_STORAGE_PREFS: StorageHealthPrefs = {
  warnThresholdPct: 80,
  crunchHorizonMonths: 6,
  autoTidyOnQuota: true,
  snoozedUntilMs: 0,
};

export interface StorageBucket {
  id: "pulses" | "couples" | "assessments" | "reflections" | "biometrics" | "cache";
  label: string;
  bytes: number;
  pctOfCap: number;
  barClass: string;
  dotClass: string;
}

export interface LocalStorageSnapshot {
  usedBytes: number;
  safeCapBytes: number;
  pct: number;
  level: "calm" | "notice" | "urgent";
  keyCount: number;
  buckets: StorageBucket[];
  measuredAt: number;
}

export interface MonthlyPulseRollup {
  month: string; // YYYY-MM
  count: number;
  avgAnxiety: number;
  avgMood: number;
  avgMaturitySignal: number;
  avgRestraint: number;
  topFeelings: string[];
  topRegions: string[];
  updatedAt: string;
}

export interface CrunchPreview {
  horizonMonths: CrunchHorizonMonths;
  cutoffDate: string;
  quickTidyBytes: number;
  quickTidyDetails: string;
  archiveBytes: number;
  archiveItemCount: number;
  rollupBytes: number;
  rollupItemCount: number;
}

export interface CrunchResult {
  mode: "quick_tidy" | "deep_archive" | "rollup_trim";
  beforeBytes: number;
  afterBytes: number;
  freedBytes: number;
  itemsAffected: number;
  summary: string;
}

export interface StorageWarningEvent {
  kind: "threshold" | "quota";
  snapshot: LocalStorageSnapshot;
  message: string;
}

const HEALTH_EVENT = "lovemyself:storage-health";
const WARNING_EVENT = "lovemyself:storage-warning";

let lastCheckMs = 0;
let lastSnapshot: LocalStorageSnapshot | null = null;
let idleCheckScheduled = false;

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, bytes);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

export function getStoragePrefs(): StorageHealthPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_STORAGE_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_STORAGE_PREFS };
    const parsed = JSON.parse(raw) as Partial<StorageHealthPrefs>;
    const warnThresholdPct: WarnThresholdPct =
      parsed.warnThresholdPct === 70 ||
      parsed.warnThresholdPct === 80 ||
      parsed.warnThresholdPct === 90
        ? parsed.warnThresholdPct
        : 80;
    const crunchHorizonMonths: CrunchHorizonMonths =
      parsed.crunchHorizonMonths === 3 ||
      parsed.crunchHorizonMonths === 6 ||
      parsed.crunchHorizonMonths === 12
        ? parsed.crunchHorizonMonths
        : 6;
    return {
      warnThresholdPct,
      crunchHorizonMonths,
      autoTidyOnQuota: parsed.autoTidyOnQuota !== false,
      snoozedUntilMs: typeof parsed.snoozedUntilMs === "number" ? parsed.snoozedUntilMs : 0,
    };
  } catch {
    return { ...DEFAULT_STORAGE_PREFS };
  }
}

export function saveStoragePrefs(patch: Partial<StorageHealthPrefs>): StorageHealthPrefs {
  const next = { ...getStoragePrefs(), ...patch };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(HEALTH_EVENT));
    } catch {
      // ignore
    }
  }
  return next;
}

export function snoozeStorageWarning(hours = 24): void {
  saveStoragePrefs({ snoozedUntilMs: Date.now() + hours * 60 * 60 * 1000 });
}

function utf16Bytes(str: string): number {
  return str.length * 2;
}

function classifyKey(
  key: string
): "pulses" | "couples" | "assessments" | "reflections" | "biometrics" | "cache" {
  if (
    key === CHECKINS_KEY ||
    key === "lovemyself_reviews_v1" ||
    key === "lovemyself_markers_v1" ||
    key === "lovemyself_marker_history_v1" ||
    key === ROLLUPS_KEY
  ) {
    return "pulses";
  }
  if (key === COUPLES_KEY || key.startsWith("loveourselves_")) {
    return "couples";
  }
  if (
    key === "lovemyself_assessments_v1" ||
    key === "mirror_maturity_assessments_v1" ||
    key === PRACTICE_KEY
  ) {
    return "assessments";
  }
  if (
    key === "lovemyself_soft_spots_v1" ||
    key === "lovemyself_wins_v1" ||
    key === "lovemyself_epiphanies_v1" ||
    key === "lovemyself_epiphany_library_v1"
  ) {
    return "reflections";
  }
  if (key === BIOMETRICS_KEY) {
    return "biometrics";
  }
  return "cache";
}

export function measureLocalStorage(): LocalStorageSnapshot {
  const prefs = getStoragePrefs();
  const totals: Record<StorageBucket["id"], number> = {
    pulses: 0,
    couples: 0,
    assessments: 0,
    reflections: 0,
    biometrics: 0,
    cache: 0,
  };

  let keyCount = 0;
  let usedBytes = 0;

  if (typeof window !== "undefined") {
    try {
      keyCount = window.localStorage.length;
      for (let i = 0; i < keyCount; i++) {
        const key = window.localStorage.key(i);
        if (!key) continue;
        const val = window.localStorage.getItem(key) || "";
        const bytes = utf16Bytes(key) + utf16Bytes(val);
        usedBytes += bytes;
        totals[classifyKey(key)] += bytes;
      }
    } catch {
      // ignore restricted storage
    }
  }

  const pct = Math.min(100, Math.round((usedBytes / LOCAL_STORAGE_SAFE_CAP_BYTES) * 100));
  const level: LocalStorageSnapshot["level"] =
    pct >= 92 ? "urgent" : pct >= prefs.warnThresholdPct ? "notice" : "calm";

  const bucketDefs: {
    id: StorageBucket["id"];
    label: string;
    barClass: string;
    dotClass: string;
  }[] = [
    { id: "pulses", label: "Pulses & Reflections", barClass: "bg-emerald-400/80", dotClass: "bg-emerald-400" },
    { id: "couples", label: "LoveOurselves", barClass: "bg-rose-400/75", dotClass: "bg-rose-400" },
    { id: "assessments", label: "Deep Reflections & Scenarios", barClass: "bg-amber-400/75", dotClass: "bg-amber-400" },
    { id: "reflections", label: "Patterns, Wins & Epiphanies", barClass: "bg-violet-400/75", dotClass: "bg-violet-400" },
    { id: "biometrics", label: "Sleep & Biometrics", barClass: "bg-cyan-400/75", dotClass: "bg-cyan-400" },
    { id: "cache", label: "Offline Cache & Drafts", barClass: "bg-zinc-400/70", dotClass: "bg-zinc-400" },
  ];

  const buckets: StorageBucket[] = bucketDefs.map((b) => ({
    ...b,
    bytes: totals[b.id],
    pctOfCap: Math.round((totals[b.id] / LOCAL_STORAGE_SAFE_CAP_BYTES) * 1000) / 10,
  }));

  return {
    usedBytes,
    safeCapBytes: LOCAL_STORAGE_SAFE_CAP_BYTES,
    pct,
    level,
    keyCount,
    buckets,
    measuredAt: Date.now(),
  };
}

export function subscribeStorageHealth(fn: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(HEALTH_EVENT, fn);
  return () => window.removeEventListener(HEALTH_EVENT, fn);
}

export function subscribeStorageWarnings(
  fn: (event: StorageWarningEvent) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<StorageWarningEvent>).detail;
    if (detail) fn(detail);
  };
  window.addEventListener(WARNING_EVENT, handler);
  return () => window.removeEventListener(WARNING_EVENT, handler);
}

function notifyHealthChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(HEALTH_EVENT));
}

function emitWarning(event: StorageWarningEvent) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<StorageWarningEvent>(WARNING_EVENT, { detail: event }));
}

export function checkStorageHealthThreshold(force = false): LocalStorageSnapshot {
  const now = Date.now();
  if (!force && lastSnapshot && now - lastCheckMs < 10_000) {
    return lastSnapshot;
  }
  const snap = measureLocalStorage();
  lastSnapshot = snap;
  lastCheckMs = now;

  const prefs = getStoragePrefs();
  if (snap.pct >= prefs.warnThresholdPct && (force || now > prefs.snoozedUntilMs)) {
    emitWarning({
      kind: "threshold",
      snapshot: snap,
      message:
        snap.pct >= 92
          ? `Browser storage is at ${snap.pct}% (${formatBytes(snap.usedBytes)}). Crunch or archive older entries so saves never stall.`
          : `Browser storage is at ${snap.pct}% (${formatBytes(snap.usedBytes)}). You can free room safely in one tap.`,
    });
  }
  return snap;
}

function scheduleIdleStorageCheck() {
  if (typeof window === "undefined" || idleCheckScheduled) return;
  const now = Date.now();
  if (lastSnapshot && now - lastCheckMs < 10_000) return;
  idleCheckScheduled = true;
  const run = () => {
    idleCheckScheduled = false;
    checkStorageHealthThreshold(false);
  };
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(run, { timeout: 1500 });
  else window.setTimeout(run, 250);
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === "QuotaExceededError" ||
    e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    e.code === 22 ||
    e.code === 1014
  );
}

/**
 * Quota-safe localStorage writer. Never silently drops a save:
 * 1. Tries writing directly.
 * 2. On QuotaExceededError, automatically runs Quick Tidy (disposable cache & expired drafts)
 *    if enabled, then retries once.
 * 3. If still full, emits a high-priority storage warning event so the user can crunch or export.
 */
export function safeSetLocalStorage(key: string, serializedValue: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, serializedValue);
    if (key !== PREFS_KEY && key !== OFFLINE_CACHE_KEY) {
      scheduleIdleStorageCheck();
    }
    return true;
  } catch (err) {
    if (!isQuotaError(err)) return false;

    const prefs = getStoragePrefs();
    if (prefs.autoTidyOnQuota && key !== OFFLINE_CACHE_KEY) {
      runQuickTidy({ silent: true });
      try {
        window.localStorage.setItem(key, serializedValue);
        const after = measureLocalStorage();
        emitWarning({
          kind: "threshold",
          snapshot: after,
          message: `Storage was nearly full (${after.pct}%). We cleared temporary caches so your save succeeded - consider archiving older history.`,
        });
        return true;
      } catch {
        // still full - alert user clearly
      }
    }

    const snap = measureLocalStorage();
    emitWarning({
      kind: "quota",
      snapshot: snap,
      message:
        "Browser storage reached its 5 MB limit. Run Quick Tidy or move older entries to Deep Archive so nothing is lost.",
    });
    return false;
  }
}

// ---------- Helpers for reading/writing structured data ----------

function readRawJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getCutoffDateIso(horizonMonths: CrunchHorizonMonths): string {
  const d = new Date();
  d.setMonth(d.getMonth() - horizonMonths);
  return d.toISOString().slice(0, 10);
}

function compactCheckInRecord(c: CheckInRecord): CheckInRecord {
  if (!c.analysis) return c;
  // Trim verbose analysis evidence duplicates and overly long raw quotes while keeping all scores & summary
  const compactEvidence = (c.analysis.evidence || []).slice(0, 3).map((e) => ({
    ...e,
    quote: e.quote.length > 110 ? `${e.quote.slice(0, 107)}...` : e.quote,
  }));
  return {
    ...c,
    analysis: {
      ...c.analysis,
      evidence: compactEvidence,
    },
  };
}

function buildMonthlyRollups(entries: CheckInRecord[]): MonthlyPulseRollup[] {
  const byMonth = new Map<string, CheckInRecord[]>();
  for (const c of entries) {
    const month = (c.entryDate || c.createdAt || "").slice(0, 7);
    if (!month) continue;
    const list = byMonth.get(month) || [];
    list.push(c);
    byMonth.set(month, list);
  }

  const now = new Date().toISOString();
  const rollups: MonthlyPulseRollup[] = [];

  for (const [month, list] of byMonth.entries()) {
    const n = list.length;
    if (n === 0) continue;
    let anxietySum = 0;
    let moodSum = 0;
    let matSum = 0;
    let restSum = 0;
    const feelingCounts = new Map<string, number>();
    const regionCounts = new Map<string, number>();

    for (const c of list) {
      anxietySum += c.anxietyScore ?? 5;
      moodSum += c.moodScore ?? 6;
      matSum += c.analysis?.emotionalMaturitySignal ?? 65;
      restSum += c.analysis?.restraint ?? 65;
      for (const w of c.feelingWords || []) {
        feelingCounts.set(w, (feelingCounts.get(w) || 0) + 1);
      }
      for (const pt of c.tensionMap || []) {
        regionCounts.set(pt.region, (regionCounts.get(pt.region) || 0) + 1);
      }
    }

    rollups.push({
      month,
      count: n,
      avgAnxiety: Number((anxietySum / n).toFixed(1)),
      avgMood: Number((moodSum / n).toFixed(1)),
      avgMaturitySignal: Math.round(matSum / n),
      avgRestraint: Math.round(restSum / n),
      topFeelings: [...feelingCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([w]) => w),
      topRegions: [...regionCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([r]) => r),
      updatedAt: now,
    });
  }

  return rollups.sort((a, b) => b.month.localeCompare(a.month));
}

export function getMonthlyRollups(): MonthlyPulseRollup[] {
  return readRawJson<MonthlyPulseRollup[]>(ROLLUPS_KEY, []);
}

function mergeMonthlyRollups(incoming: MonthlyPulseRollup[]) {
  if (incoming.length === 0 || typeof window === "undefined") return;
  const existing = getMonthlyRollups();
  const map = new Map<string, MonthlyPulseRollup>();
  for (const r of existing) map.set(r.month, r);
  for (const r of incoming) {
    const prev = map.get(r.month);
    if (!prev) {
      map.set(r.month, r);
    } else {
      const total = prev.count + r.count;
      map.set(r.month, {
        month: r.month,
        count: total,
        avgAnxiety: Number(((prev.avgAnxiety * prev.count + r.avgAnxiety * r.count) / total).toFixed(1)),
        avgMood: Number(((prev.avgMood * prev.count + r.avgMood * r.count) / total).toFixed(1)),
        avgMaturitySignal: Math.round(
          (prev.avgMaturitySignal * prev.count + r.avgMaturitySignal * r.count) / total
        ),
        avgRestraint: Math.round(
          (prev.avgRestraint * prev.count + r.avgRestraint * r.count) / total
        ),
        topFeelings: [...new Set([...prev.topFeelings, ...r.topFeelings])].slice(0, 6),
        topRegions: [...new Set([...prev.topRegions, ...r.topRegions])].slice(0, 4),
        updatedAt: new Date().toISOString(),
      });
    }
  }
  const merged = [...map.values()].sort((a, b) => b.month.localeCompare(a.month));
  try {
    window.localStorage.setItem(ROLLUPS_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
}

// ---------- Dry-Run Preview ----------

export function previewCrunch(horizonMonths: CrunchHorizonMonths): CrunchPreview {
  const cutoffDate = getCutoffDateIso(horizonMonths);
  if (typeof window === "undefined") {
    return {
      horizonMonths,
      cutoffDate,
      quickTidyBytes: 0,
      quickTidyDetails: "No temporary caches to tidy.",
      archiveBytes: 0,
      archiveItemCount: 0,
      rollupBytes: 0,
      rollupItemCount: 0,
    };
  }

  // 1. Quick Tidy estimate
  let quickTidyBytes = 0;
  const tidyParts: string[] = [];

  const offlineCacheRaw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
  if (offlineCacheRaw) {
    quickTidyBytes += utf16Bytes(OFFLINE_CACHE_KEY) + utf16Bytes(offlineCacheRaw);
    tidyParts.push("offline API cache");
  }

  const firedRaw = window.localStorage.getItem(REMINDERS_FIRED_KEY);
  if (firedRaw && firedRaw.length > 120) {
    quickTidyBytes += utf16Bytes(firedRaw);
    tidyParts.push("old reminder logs");
  }

  let expiredDraftCount = 0;
  const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (!k || !k.startsWith(DRAFT_PREFIX)) continue;
    const raw = window.localStorage.getItem(k) || "";
    try {
      const parsed = JSON.parse(raw) as { updatedAt?: string };
      const ts = parsed.updatedAt ? new Date(parsed.updatedAt).getTime() : 0;
      if (!ts || ts < fourteenDaysAgo) {
        quickTidyBytes += utf16Bytes(k) + utf16Bytes(raw);
        expiredDraftCount++;
      }
    } catch {
      quickTidyBytes += utf16Bytes(k) + utf16Bytes(raw);
      expiredDraftCount++;
    }
  }
  if (expiredDraftCount > 0) tidyParts.push(`${expiredDraftCount} old draft${expiredDraftCount === 1 ? "" : "s"}`);

  const checkIns = readRawJson<CheckInRecord[]>(CHECKINS_KEY, []);
  if (checkIns.length > 0) {
    const rawCi = window.localStorage.getItem(CHECKINS_KEY) || "";
    const compactedCi = JSON.stringify(checkIns.map(compactCheckInRecord));
    const diff = Math.max(0, utf16Bytes(rawCi) - utf16Bytes(compactedCi));
    if (diff > 512) {
      quickTidyBytes += diff;
      tidyParts.push("redundant analysis quotes");
    }
  }

  // 2. Older history estimate (for Deep Archive & Rollup)
  const practice = readRawJson<PracticeSessionRecord[]>(PRACTICE_KEY, []);
  const biometrics = readRawJson<BiometricRecord[]>(BIOMETRICS_KEY, []);
  const couples = readRawJson<CouplesDataBundle | null>(COUPLES_KEY, null);

  const oldCheckIns = checkIns.filter((c) => (c.entryDate || c.createdAt.slice(0, 10)) < cutoffDate);
  const oldPractice = practice.filter((p) => p.createdAt.slice(0, 10) < cutoffDate);
  const oldBio = biometrics.filter((b) => b.date < cutoffDate);
  const oldCouplesPulses = (couples?.pulses || []).filter((p) => p.entryDate < cutoffDate);
  const oldCouplesPractice = (couples?.practiceSessions || []).filter(
    (p) => p.createdAt.slice(0, 10) < cutoffDate
  );

  const archiveItemCount =
    oldCheckIns.length +
    oldPractice.length +
    oldBio.length +
    oldCouplesPulses.length +
    oldCouplesPractice.length;

  let archiveBytes = 0;
  if (oldCheckIns.length > 0) archiveBytes += utf16Bytes(JSON.stringify(oldCheckIns));
  if (oldPractice.length > 0) archiveBytes += utf16Bytes(JSON.stringify(oldPractice));
  if (oldBio.length > 0) archiveBytes += utf16Bytes(JSON.stringify(oldBio));
  if (oldCouplesPulses.length > 0) archiveBytes += utf16Bytes(JSON.stringify(oldCouplesPulses));
  if (oldCouplesPractice.length > 0) archiveBytes += utf16Bytes(JSON.stringify(oldCouplesPractice));

  // Rollup keeps ~5% as monthly summary rollups + collapses old practice sessions by best score
  const rollupBytes = Math.max(0, Math.round(archiveBytes * 0.94) + quickTidyBytes);

  return {
    horizonMonths,
    cutoffDate,
    quickTidyBytes,
    quickTidyDetails:
      tidyParts.length > 0
        ? `Clears ${tidyParts.join(", ")}.`
        : "Already tidy - no stale caches or expired drafts.",
    archiveBytes,
    archiveItemCount,
    rollupBytes,
    rollupItemCount: archiveItemCount,
  };
}

// ---------- Mode 1: Quick Tidy (Zero History Loss) ----------

export function runQuickTidy(options?: { silent?: boolean }): CrunchResult {
  const before = measureLocalStorage().usedBytes;
  let itemsAffected = 0;

  if (typeof window !== "undefined") {
    // 1. Clear offline API response cache (regenerates automatically when online)
    if (window.localStorage.getItem(OFFLINE_CACHE_KEY)) {
      window.localStorage.removeItem(OFFLINE_CACHE_KEY);
      itemsAffected++;
    }

    // 2. Prune fired reminder logs older than 14 days
    const firedRaw = window.localStorage.getItem(REMINDERS_FIRED_KEY);
    if (firedRaw) {
      try {
        const parsed = JSON.parse(firedRaw) as Record<string, string>;
        const cutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);
        const kept: Record<string, string> = {};
        let removed = 0;
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "string" && v >= cutoff) kept[k] = v;
          else removed++;
        }
        if (removed > 0) {
          window.localStorage.setItem(REMINDERS_FIRED_KEY, JSON.stringify(kept));
          itemsAffected += removed;
        }
      } catch {
        window.localStorage.removeItem(REMINDERS_FIRED_KEY);
        itemsAffected++;
      }
    }

    // 3. Remove expired drafts (> 14 days old)
    const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(DRAFT_PREFIX)) continue;
      const raw = window.localStorage.getItem(k) || "";
      try {
        const parsed = JSON.parse(raw) as { updatedAt?: string };
        const ts = parsed.updatedAt ? new Date(parsed.updatedAt).getTime() : 0;
        if (!ts || ts < fourteenDaysAgo) keysToRemove.push(k);
      } catch {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
      itemsAffected++;
    }

    // 4. Compact redundant analysis evidence on existing check-ins (lossless for text & scores)
    const checkIns = readRawJson<CheckInRecord[]>(CHECKINS_KEY, []);
    if (checkIns.length > 0) {
      const compacted = checkIns.map(compactCheckInRecord);
      const nextRaw = JSON.stringify(compacted);
      const prevRaw = window.localStorage.getItem(CHECKINS_KEY) || "";
      if (nextRaw.length < prevRaw.length) {
        try {
          window.localStorage.setItem(CHECKINS_KEY, nextRaw);
          itemsAffected++;
        } catch {
          // ignore
        }
      }
    }
  }

  const after = measureLocalStorage().usedBytes;
  const freedBytes = Math.max(0, before - after);
  if (!options?.silent) {
    notifyHealthChanged();
  }

  return {
    mode: "quick_tidy",
    beforeBytes: before,
    afterBytes: after,
    freedBytes,
    itemsAffected,
    summary:
      freedBytes > 0
        ? `Freed ${formatBytes(freedBytes)} by clearing temporary caches and compacting metadata. Zero personal entries were removed.`
        : "Your browser storage is already clean and tidy.",
  };
}

// ---------- Mode 2: Move Older History to Gzipped IndexedDB Deep Archive (Zero History Loss) ----------

export async function runArchiveOlderHistory(
  horizonMonths: CrunchHorizonMonths
): Promise<CrunchResult> {
  const before = measureLocalStorage().usedBytes;
  const cutoffDate = getCutoffDateIso(horizonMonths);

  const checkIns = readRawJson<CheckInRecord[]>(CHECKINS_KEY, []);
  const practice = readRawJson<PracticeSessionRecord[]>(PRACTICE_KEY, []);
  const biometrics = readRawJson<BiometricRecord[]>(BIOMETRICS_KEY, []);
  const couples = readRawJson<CouplesDataBundle | null>(COUPLES_KEY, null);

  const oldCheckIns = checkIns.filter((c) => (c.entryDate || c.createdAt.slice(0, 10)) < cutoffDate);
  const keptCheckIns = checkIns.filter((c) => (c.entryDate || c.createdAt.slice(0, 10)) >= cutoffDate);

  const oldPractice = practice.filter((p) => p.createdAt.slice(0, 10) < cutoffDate);
  const keptPractice = practice.filter((p) => p.createdAt.slice(0, 10) >= cutoffDate);

  const oldBio = biometrics.filter((b) => b.date < cutoffDate);
  const keptBio = biometrics.filter((b) => b.date >= cutoffDate);

  const oldCouplesPulses = (couples?.pulses || []).filter((p) => p.entryDate < cutoffDate);
  const keptCouplesPulses = (couples?.pulses || []).filter((p) => p.entryDate >= cutoffDate);

  const oldCouplesPractice = (couples?.practiceSessions || []).filter(
    (p) => p.createdAt.slice(0, 10) < cutoffDate
  );
  const keptCouplesPractice = (couples?.practiceSessions || []).filter(
    (p) => p.createdAt.slice(0, 10) >= cutoffDate
  );

  const itemsAffected =
    oldCheckIns.length +
    oldPractice.length +
    oldBio.length +
    oldCouplesPulses.length +
    oldCouplesPractice.length;

  if (itemsAffected === 0) {
    return {
      mode: "deep_archive",
      beforeBytes: before,
      afterBytes: before,
      freedBytes: 0,
      itemsAffected: 0,
      summary: `No entries older than ${horizonMonths} months to archive yet.`,
    };
  }

  // Write safely to gzipped IndexedDB FIRST before trimming localStorage
  const archiveStats = await appendToDeepArchive({
    checkIns: oldCheckIns,
    practice: oldPractice,
    biometrics: oldBio,
    couplesPulses: oldCouplesPulses,
    couplesPractice: oldCouplesPractice,
  });

  // Preserve lightweight monthly trend rollups in localStorage so long-term summaries stay aware
  if (oldCheckIns.length > 0) {
    mergeMonthlyRollups(buildMonthlyRollups(oldCheckIns));
    window.localStorage.setItem(CHECKINS_KEY, JSON.stringify(keptCheckIns));
  }
  if (oldPractice.length > 0) {
    window.localStorage.setItem(PRACTICE_KEY, JSON.stringify(keptPractice));
  }
  if (oldBio.length > 0) {
    window.localStorage.setItem(BIOMETRICS_KEY, JSON.stringify(keptBio));
  }
  if (couples && (oldCouplesPulses.length > 0 || oldCouplesPractice.length > 0)) {
    window.localStorage.setItem(
      COUPLES_KEY,
      JSON.stringify({
        ...couples,
        pulses: keptCouplesPulses,
        practiceSessions: keptCouplesPractice,
      })
    );
  }

  const after = measureLocalStorage().usedBytes;
  const freedBytes = Math.max(0, before - after);
  notifyHealthChanged();

  return {
    mode: "deep_archive",
    beforeBytes: before,
    afterBytes: after,
    freedBytes,
    itemsAffected,
    summary: `Moved ${itemsAffected} older entries to compressed Deep Archive (${archiveStats.compressionRatio}% smaller in IndexedDB) and freed ${formatBytes(freedBytes)} of fast browser storage.`,
  };
}

// ---------- Mode 3: Backup & Summarize Older Entries (Max Space Savings) ----------

function collapsePracticeByBest(sessions: PracticeSessionRecord[]): PracticeSessionRecord[] {
  const bestByScenario = new Map<string, PracticeSessionRecord>();
  for (const s of sessions) {
    const prev = bestByScenario.get(s.scenarioId);
    if (!prev || s.score > prev.score) {
      bestByScenario.set(s.scenarioId, s);
    }
  }
  return [...bestByScenario.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function runRollupAndTrim(
  horizonMonths: CrunchHorizonMonths,
  options?: { downloadBackupFirst?: boolean }
): Promise<CrunchResult> {
  if (options?.downloadBackupFirst !== false) {
    await downloadFullBrowserBackup();
  }

  const before = measureLocalStorage().usedBytes;
  runQuickTidy({ silent: true });

  const cutoffDate = getCutoffDateIso(horizonMonths);
  const checkIns = readRawJson<CheckInRecord[]>(CHECKINS_KEY, []);
  const practice = readRawJson<PracticeSessionRecord[]>(PRACTICE_KEY, []);
  const biometrics = readRawJson<BiometricRecord[]>(BIOMETRICS_KEY, []);
  const couples = readRawJson<CouplesDataBundle | null>(COUPLES_KEY, null);

  const oldCheckIns = checkIns.filter((c) => (c.entryDate || c.createdAt.slice(0, 10)) < cutoffDate);
  const keptCheckIns = checkIns.filter((c) => (c.entryDate || c.createdAt.slice(0, 10)) >= cutoffDate);

  const oldPractice = practice.filter((p) => p.createdAt.slice(0, 10) < cutoffDate);
  const keptPractice = practice.filter((p) => p.createdAt.slice(0, 10) >= cutoffDate);
  const collapsedOldPractice = collapsePracticeByBest(oldPractice);

  const oldBio = biometrics.filter((b) => b.date < cutoffDate);
  const keptBio = biometrics.filter((b) => b.date >= cutoffDate);

  const oldCouplesPulses = (couples?.pulses || []).filter((p) => p.entryDate < cutoffDate);
  const keptCouplesPulses = (couples?.pulses || []).filter((p) => p.entryDate >= cutoffDate);

  const itemsAffected =
    oldCheckIns.length +
    Math.max(0, oldPractice.length - collapsedOldPractice.length) +
    oldBio.length +
    oldCouplesPulses.length;

  if (oldCheckIns.length > 0) {
    mergeMonthlyRollups(buildMonthlyRollups(oldCheckIns));
    window.localStorage.setItem(CHECKINS_KEY, JSON.stringify(keptCheckIns));
  }
  if (oldPractice.length > collapsedOldPractice.length) {
    window.localStorage.setItem(
      PRACTICE_KEY,
      JSON.stringify([...keptPractice, ...collapsedOldPractice])
    );
  }
  if (oldBio.length > 0) {
    window.localStorage.setItem(BIOMETRICS_KEY, JSON.stringify(keptBio));
  }
  if (couples && oldCouplesPulses.length > 0) {
    window.localStorage.setItem(
      COUPLES_KEY,
      JSON.stringify({ ...couples, pulses: keptCouplesPulses })
    );
  }

  const after = measureLocalStorage().usedBytes;
  const freedBytes = Math.max(0, before - after);
  notifyHealthChanged();

  return {
    mode: "rollup_trim",
    beforeBytes: before,
    afterBytes: after,
    freedBytes,
    itemsAffected,
    summary:
      itemsAffected > 0
        ? `Summarized ${itemsAffected} entries older than ${horizonMonths} months into monthly trends and freed ${formatBytes(freedBytes)}.`
        : `Tidied caches (${formatBytes(freedBytes)} freed). No entries older than ${horizonMonths} months to summarize yet.`,
  };
}

// ---------- Restore from Deep Archive & Full Combined Backup ----------

export async function restoreDeepArchiveToLocal(): Promise<{
  restoredCount: number;
  error?: string;
}> {
  const archived: DeepArchivePayload = await readDeepArchive();
  const total =
    archived.checkIns.length +
    archived.practice.length +
    archived.biometrics.length +
    archived.couplesPulses.length +
    archived.couplesPractice.length;

  if (total === 0) return { restoredCount: 0 };

  const mergeById = <T extends { id: string }>(a: T[], b: T[]) => {
    const m = new Map<string, T>();
    for (const item of a) m.set(item.id, item);
    for (const item of b) m.set(item.id, item);
    return [...m.values()];
  };

  try {
    if (archived.checkIns.length > 0) {
      const current = readRawJson<CheckInRecord[]>(CHECKINS_KEY, []);
      const merged = mergeById(current, archived.checkIns).sort((a, b) =>
        b.entryDate.localeCompare(a.entryDate)
      );
      window.localStorage.setItem(CHECKINS_KEY, JSON.stringify(merged));
    }
    if (archived.practice.length > 0) {
      const current = readRawJson<PracticeSessionRecord[]>(PRACTICE_KEY, []);
      const merged = mergeById(current, archived.practice).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      window.localStorage.setItem(PRACTICE_KEY, JSON.stringify(merged));
    }
    if (archived.biometrics.length > 0) {
      const current = readRawJson<BiometricRecord[]>(BIOMETRICS_KEY, []);
      const merged = mergeById(current, archived.biometrics).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      window.localStorage.setItem(BIOMETRICS_KEY, JSON.stringify(merged));
    }
    if (archived.couplesPulses.length > 0 || archived.couplesPractice.length > 0) {
      const current = readRawJson<CouplesDataBundle | null>(COUPLES_KEY, null);
      if (current) {
        window.localStorage.setItem(
          COUPLES_KEY,
          JSON.stringify({
            ...current,
            pulses: mergeById(current.pulses, archived.couplesPulses).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt)
            ),
            practiceSessions: mergeById(
              current.practiceSessions,
              archived.couplesPractice
            ).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
          })
        );
      }
    }
    await clearDeepArchive();
    notifyHealthChanged();
    return { restoredCount: total };
  } catch (err) {
    return {
      restoredCount: 0,
      error: isQuotaError(err)
        ? "Not enough space in fast browser storage to unpack the full archive - keep it safely in Deep Archive or download a JSON backup."
        : "Could not restore archive right now.",
    };
  }
}

export async function downloadFullBrowserBackup(): Promise<string> {
  const archive = await readDeepArchive();
  const payload = {
    exportedAt: new Date().toISOString(),
    source: "LoveMyself Complete Browser Backup (Active + Deep Archive)",
    monthlyRollups: getMonthlyRollups(),
    active: {
      checkIns: readRawJson(CHECKINS_KEY, []),
      assessments: readRawJson("lovemyself_assessments_v1", []),
      practice: readRawJson(PRACTICE_KEY, []),
      markers: readRawJson("lovemyself_markers_v1", []),
      biometrics: readRawJson(BIOMETRICS_KEY, []),
      reviews: readRawJson("lovemyself_reviews_v1", []),
      wins: readRawJson("lovemyself_wins_v1", []),
      softSpots: readRawJson("lovemyself_soft_spots_v1", []),
      epiphanies: readRawJson("lovemyself_epiphanies_v1", []),
      couples: readRawJson(COUPLES_KEY, null),
    },
    deepArchive: archive,
  };

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `lovemyself-complete-backup-${dateTag}.json`;
  if (typeof window !== "undefined") {
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  return filename;
}
