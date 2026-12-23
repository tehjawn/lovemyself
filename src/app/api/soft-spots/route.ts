import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import type {
  SoftSpotEmblemId,
  SoftSpotRecord,
  SoftSpotStage,
} from "@/types/mirror";

export const dynamic = "force-dynamic";

const VALID_EMBLEMS = new Set<SoftSpotEmblemId>([
  "pebble",
  "raindrop",
  "leaf",
  "cloud",
  "shell",
  "candle",
]);

const VALID_STAGES = new Set<SoftSpotStage>(["tender", "noticing", "softening"]);

const VALID_DIMENSIONS = new Set([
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

export async function GET() {
  try {
    return NextResponse.json({ softSpots: listSoftSpots() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load soft spots" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      emblem?: SoftSpotEmblemId;
      stage?: SoftSpotStage;
      gentleAnchor?: string;
      protecting?: string;
      bodyCues?: string[];
      oldReflexes?: string[];
      dimension?: string | null;
    };

    const title = String(body.title || "").trim().slice(0, 180);
    if (!title) {
      return NextResponse.json(
        { error: "Give this soft spot a brief name first." },
        { status: 400 }
      );
    }

    const emblem: SoftSpotEmblemId =
      body.emblem && VALID_EMBLEMS.has(body.emblem) ? body.emblem : "pebble";
    const stage: SoftSpotStage =
      body.stage && VALID_STAGES.has(body.stage) ? body.stage : "tender";
    const gentleAnchor = String(body.gentleAnchor || "").trim().slice(0, 320);
    const protecting = String(body.protecting || "").trim().slice(0, 320);
    const bodyCues = Array.isArray(body.bodyCues)
      ? body.bodyCues.map((s) => String(s).trim().slice(0, 48)).filter(Boolean).slice(0, 8)
      : [];
    const oldReflexes = Array.isArray(body.oldReflexes)
      ? body.oldReflexes.map((s) => String(s).trim().slice(0, 48)).filter(Boolean).slice(0, 8)
      : [];
    const dimension =
      typeof body.dimension === "string" && VALID_DIMENSIONS.has(body.dimension)
        ? body.dimension
        : null;

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const sqlite = ensureSoftSpotsTable();
    sqlite
      .prepare(
        `
      INSERT INTO soft_spots (
        id, title, emblem, stage, gentle_anchor, protecting,
        body_cues_json, old_reflexes_json, dimension,
        visited_count, handled_count, last_visited_at, last_handled_at,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, NULL, ?, ?)
    `
      )
      .run(
        id,
        title,
        emblem,
        stage,
        gentleAnchor,
        protecting,
        JSON.stringify(bodyCues),
        JSON.stringify(oldReflexes),
        dimension,
        now,
        now
      );

    const softSpots = listSoftSpots();
    const created = softSpots.find((s) => s.id === id) || softSpots[0];
    return NextResponse.json({ softSpot: created, softSpots }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save soft spot" },
      { status: 500 }
    );
  }
}
