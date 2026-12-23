import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { listMarkers, listMarkerHistory } from "@/lib/repo";
import type { MarkerStatus } from "@/types/mirror";

export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set<MarkerStatus>(["strong", "building", "focus", "therapy"]);

export async function GET() {
  try {
    return NextResponse.json({
      markers: listMarkers(),
      history: listMarkerHistory(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load markers" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id: number;
      status?: MarkerStatus;
      takeaway?: string;
      notes?: string;
      historyNote?: string;
    };

    const sqlite = getSqlite();
    const existing = sqlite
      .prepare("SELECT * FROM maturity_markers WHERE id = ?")
      .get(body.id) as {
      id: number;
      status: MarkerStatus;
      takeaway: string;
      notes: string;
    } | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Marker not found" }, { status: 404 });
    }

    const nextStatus =
      body.status && VALID_STATUSES.has(body.status) ? body.status : existing.status;
    const nextTakeaway =
      body.takeaway !== undefined ? body.takeaway.trim() : existing.takeaway;
    const nextNotes = body.notes !== undefined ? body.notes : existing.notes;
    const now = new Date().toISOString();

    const tx = sqlite.transaction(() => {
      sqlite
        .prepare(
          "UPDATE maturity_markers SET status = ?, takeaway = ?, notes = ?, updated_at = ? WHERE id = ?"
        )
        .run(nextStatus, nextTakeaway, nextNotes, now, body.id);

      if (nextStatus !== existing.status || body.historyNote) {
        sqlite
          .prepare(
            "INSERT INTO marker_history (marker_id, previous_status, new_status, note, recorded_at) VALUES (?, ?, ?, ?, ?)"
          )
          .run(
            body.id,
            existing.status,
            nextStatus,
            body.historyNote || `Moved from ${existing.status} to ${nextStatus}`,
            now
          );
      }
    });
    tx();

    return NextResponse.json({
      markers: listMarkers(),
      history: listMarkerHistory(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update marker" },
      { status: 500 }
    );
  }
}
