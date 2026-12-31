"use client";

export const LOCAL_MUTATION_EVENT = "lovemyself:local-mutation";
export const CLOUD_SYNCED_EVENT = "lovemyself:cloud-synced";

const TOMBSTONES_KEY = "lovemyself_sync_tombstones_v1";
const MAX_TOMBSTONES = 1000;
const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export type SyncTombstoneCollection =
  | "checkIns"
  | "assessments"
  | "wins"
  | "epiphanies"
  | "patterns"
  | "connections"
  | "bookmarks"
  | "flashcards"
  | "couples_space"
  | "couples_appreciation"
  | "couples_loop"
  | "couples_reveal";

export function emitLocalMutation(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(LOCAL_MUTATION_EVENT));
  } catch {
    // ignore
  }
}

export function emitCloudSynced(detail?: { addedTotal?: number; updatedAt?: string }): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(CLOUD_SYNCED_EVENT, { detail }));
  } catch {
    // ignore
  }
}

function pruneTombstones(map: Record<string, string>): Record<string, string> {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  const entries = Object.entries(map).filter(([, ts]) => {
    const ms = Date.parse(ts);
    return Number.isFinite(ms) && ms >= cutoff;
  });
  entries.sort((a, b) => b[1].localeCompare(a[1]));
  return Object.fromEntries(entries.slice(0, MAX_TOMBSTONES));
}

export function readSyncTombstones(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(TOMBSTONES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (!parsed || typeof parsed !== "object") return {};
    return pruneTombstones(parsed);
  } catch {
    return {};
  }
}

export function writeSyncTombstones(map: Record<string, string>): void {
  if (typeof window === "undefined") return;
  try {
    const pruned = pruneTombstones(map);
    window.localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(pruned));
  } catch {
    // ignore quota errors
  }
}

export function recordSyncTombstone(
  collection: SyncTombstoneCollection,
  id: string
): void {
  if (typeof window === "undefined" || !id) return;
  const map = readSyncTombstones();
  map[`${collection}:${id}`] = new Date().toISOString();
  writeSyncTombstones(map);
}

export function mergeSyncTombstones(
  incoming?: Record<string, string>
): Record<string, string> {
  const current = readSyncTombstones();
  if (!incoming || typeof incoming !== "object") return current;
  let changed = false;
  for (const [key, ts] of Object.entries(incoming)) {
    if (typeof key !== "string" || typeof ts !== "string") continue;
    if (!current[key] || ts > current[key]) {
      current[key] = ts;
      changed = true;
    }
  }
  const pruned = pruneTombstones(current);
  if (changed) {
    writeSyncTombstones(pruned);
  }
  return pruned;
}
