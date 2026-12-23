import { NextResponse } from "next/server";
import { ensureSoftSpotsTable, listSoftSpots } from "../route";
import type { SoftSpotEmblemId, SoftSpotStage } from "@/types/mirror";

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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const sqlite = ensureSoftSpotsTable();
    const existing = sqlite
      .prepare("SELECT * FROM soft_spots WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Soft spot not found" }, { status: 404 });
    }

    const body = (await request.json()) as {
      action?: "visited" | "handled";
      title?: string;
      emblem?: SoftSpotEmblemId;
      stage?: SoftSpotStage;
      gentleAnchor?: string;
      protecting?: string;
      bodyCues?: string[];
      oldReflexes?: string[];
      dimension?: string | null;
    };

    const now = new Date().toISOString();

    if (body.action === "visited") {
      sqlite
        .prepare(
          `
        UPDATE soft_spots
        SET visited_count = visited_count + 1,
            last_visited_at = ?,
            updated_at = ?
        WHERE id = ?
      `
        )
        .run(now, now, id);
    } else if (body.action === "handled") {
      sqlite
        .prepare(
          `
        UPDATE soft_spots
        SET handled_count = handled_count + 1,
            last_handled_at = ?,
            updated_at = ?
        WHERE id = ?
      `
        )
        .run(now, now, id);
    } else {
      const title =
        body.title !== undefined
          ? String(body.title).trim().slice(0, 180) || String(existing.title)
          : String(existing.title);
      const emblem =
        body.emblem && VALID_EMBLEMS.has(body.emblem)
          ? body.emblem
          : String(existing.emblem);
      const stage =
        body.stage && VALID_STAGES.has(body.stage)
          ? body.stage
          : String(existing.stage);
      const gentleAnchor =
        body.gentleAnchor !== undefined
          ? String(body.gentleAnchor).trim().slice(0, 320)
          : String(existing.gentle_anchor || "");
      const protecting =
        body.protecting !== undefined
          ? String(body.protecting).trim().slice(0, 320)
          : String(existing.protecting || "");
      const bodyCuesJson =
        Array.isArray(body.bodyCues)
          ? JSON.stringify(
              body.bodyCues.map((s) => String(s).trim().slice(0, 48)).filter(Boolean).slice(0, 8)
            )
          : String(existing.body_cues_json || "[]");
      const oldReflexesJson =
        Array.isArray(body.oldReflexes)
          ? JSON.stringify(
              body.oldReflexes
                .map((s) => String(s).trim().slice(0, 48))
                .filter(Boolean)
                .slice(0, 8)
            )
          : String(existing.old_reflexes_json || "[]");
      const dimension =
        body.dimension !== undefined
          ? typeof body.dimension === "string" && VALID_DIMENSIONS.has(body.dimension)
            ? body.dimension
            : null
          : (existing.dimension as string | null);

      sqlite
        .prepare(
          `
        UPDATE soft_spots
        SET title = ?,
            emblem = ?,
            stage = ?,
            gentle_anchor = ?,
            protecting = ?,
            body_cues_json = ?,
            old_reflexes_json = ?,
            dimension = ?,
            updated_at = ?
        WHERE id = ?
      `
        )
        .run(
          title,
          emblem,
          stage,
          gentleAnchor,
          protecting,
          bodyCuesJson,
          oldReflexesJson,
          dimension,
          now,
          id
        );
    }

    const softSpots = listSoftSpots();
    const updated = softSpots.find((s) => s.id === id);
    return NextResponse.json({ softSpot: updated, softSpots });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update soft spot" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const sqlite = ensureSoftSpotsTable();
    sqlite.prepare("DELETE FROM soft_spots WHERE id = ?").run(id);
    return NextResponse.json({ deleted: true, id, softSpots: listSoftSpots() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete soft spot" },
      { status: 500 }
    );
  }
}
