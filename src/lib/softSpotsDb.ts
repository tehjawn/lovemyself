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
  return getSqlite();
}

export function listSoftSpots(): SoftSpotRecord[] {
  const sqlite = ensureSoftSpotsTable();
  const rows = sqlite
    .prepare(
      "SELECT * FROM soft_spots ORDER BY sort_order ASC, updated_at DESC, created_at DESC LIMIT 200"
    )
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
    sortOrder: typeof r.sort_order === "number" ? r.sort_order : Number(r.sort_order) || 0,
    archived: Number(r.archived) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export function reorderSoftSpots(orderedIds: string[]): SoftSpotRecord[] {
  const sqlite = ensureSoftSpotsTable();
  const cleanIds = orderedIds
    .map((id) => String(id).trim())
    .filter(Boolean)
    .slice(0, 300);

  if (cleanIds.length > 0) {
    const update = sqlite.prepare("UPDATE soft_spots SET sort_order = ? WHERE id = ?");
    const tx = sqlite.transaction(() => {
      cleanIds.forEach((id, index) => {
        update.run(index, id);
      });
    });
    tx();
  }
  return listSoftSpots();
}
