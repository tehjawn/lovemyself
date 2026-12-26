import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  ensureSoftSpotsTable,
  listSoftSpots,
  reorderSoftSpots,
  VALID_DIMENSIONS,
  VALID_EMBLEMS,
  VALID_STAGES,
} from "@/lib/softSpotsDb";
import type { SoftSpotEmblemId, SoftSpotStage } from "@/types/mirror";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ softSpots: listSoftSpots() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load patterns" },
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
      handledCount?: number;
      lastHandledAt?: string | null;
    };

    const title = String(body.title || "").trim().slice(0, 180);
    if (!title) {
      return NextResponse.json(
        { error: "Give this pattern a brief name first." },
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
    const minRow = sqlite
      .prepare("SELECT MIN(sort_order) as minOrder FROM soft_spots")
      .get() as { minOrder: number | null } | undefined;
    const nextOrder =
      minRow && typeof minRow.minOrder === "number" ? minRow.minOrder - 1 : 0;

    const handledCount =
      typeof body.handledCount === "number" && Number.isFinite(body.handledCount)
        ? Math.max(0, Math.min(999, Math.floor(body.handledCount)))
        : 0;
    const lastHandledAt =
      typeof body.lastHandledAt === "string" && body.lastHandledAt
        ? body.lastHandledAt
        : handledCount > 0
          ? now
          : null;

    sqlite
      .prepare(
        `
      INSERT INTO soft_spots (
        id, title, emblem, stage, gentle_anchor, protecting,
        body_cues_json, old_reflexes_json, dimension,
        visited_count, handled_count, last_visited_at, last_handled_at,
        sort_order, archived, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?, ?, 0, ?, ?)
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
        handledCount,
        lastHandledAt,
        nextOrder,
        now,
        now
      );

    const softSpots = listSoftSpots();
    const created = softSpots.find((s) => s.id === id) || softSpots[0];
    return NextResponse.json({ softSpot: created, softSpots }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save pattern" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: string;
      orderedIds?: string[];
    };

    if (body.action === "reorder" && Array.isArray(body.orderedIds)) {
      const softSpots = reorderSoftSpots(body.orderedIds);
      return NextResponse.json({ softSpots });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reorder patterns" },
      { status: 500 }
    );
  }
}
