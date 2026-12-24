import { getSqlite } from "@/db";
import type {
  SoftSpotEmblemId,
  SoftSpotRecord,
  SoftSpotStage,
} from "@/types/mirror";

export const VALID_EMBLEMS = new Set<SoftSpotEmblemId>([
  "pebble",
  "raindrop",
  "leaf",
  "cloud",
  "shell",
  "candle",
]);

export const VALID_STAGES = new Set<SoftSpotStage>([
  "tender",
  "noticing",
  "softening",
]);

export const VALID_DIMENSIONS = new Set([
  "ownership",
  "autonomy",
  "deescalation",
  "non_reactive",
  "direct_expression",
  "repair",
]);

function safeParseArray(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((v) => String(v).trim()).filter(Boolean).slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

export function ensureSoftSpotsTable() {
  const sqlite = getSqlite();
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS soft_spots (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      emblem TEXT NOT NULL DEFAULT 'pebble',
      stage TEXT NOT NULL DEFAULT 'tender',
      gentle_anchor TEXT NOT NULL DEFAULT '',
      protecting TEXT NOT NULL DEFAULT '',
      body_cues_json TEXT NOT NULL DEFAULT '[]',
      old_reflexes_json TEXT NOT NULL DEFAULT '[]',
      dimension TEXT,
      visited_count INTEGER NOT NULL DEFAULT 0,
      handled_count INTEGER NOT NULL DEFAULT 0,
      last_visited_at TEXT,
      last_handled_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  return sqlite;
}

export function listSoftSpots(): SoftSpotRecord[] {
  const sqlite = ensureSoftSpotsTable();
  const rows = sqlite
    .prepare("SELECT * FROM soft_spots ORDER BY updated_at DESC, created_at DESC LIMIT 200")
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    emblem: VALID_EMBLEMS.has(String(r.emblem) as SoftSpotEmblemId)
      ? (String(r.emblem) as SoftSpotEmblemId)
      : "pebble",
    stage: VALID_STAGES.has(String(r.stage) as SoftSpotStage)
      ? (String(r.stage) as SoftSpotStage)
      : "tender",
    gentleAnchor: String(r.gentle_anchor || ""),
    protecting: String(r.protecting || ""),
    bodyCues: safeParseArray(r.body_cues_json),
    oldReflexes: safeParseArray(r.old_reflexes_json),
    dimension:
      typeof r.dimension === "string" && VALID_DIMENSIONS.has(r.dimension)
        ? r.dimension
        : null,
    visitedCount: Number(r.visited_count) || 0,
    handledCount: Number(r.handled_count) || 0,
    lastVisitedAt: r.last_visited_at ? String(r.last_visited_at) : null,
    lastHandledAt: r.last_handled_at ? String(r.last_handled_at) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}
