import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { VALID_EPIPHANY_THEMES } from "@/modules/epiphanies/library";
import type { EpiphanyThemeId } from "@/types/mirror";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      action?: "tend";
      pinned?: boolean;
      archived?: boolean;
      insight?: string;
      context?: string;
      theme?: EpiphanyThemeId;
    };

    const sqlite = getSqlite();
    const existing = sqlite
      .prepare("SELECT * FROM epiphanies WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Epiphany not found" }, { status: 404 });
    }

    if (body.action === "tend") {
      const now = new Date().toISOString();
      const nextCount = (Number(existing.tended_count) || 0) + 1;
      sqlite
        .prepare("UPDATE epiphanies SET tended_count = ?, last_tended_at = ? WHERE id = ?")
        .run(nextCount, now, id);
      return NextResponse.json({
        updated: true,
        id,
        tendedCount: nextCount,
        lastTendedAt: now,
      });
    }

    const insight =
      body.insight !== undefined
        ? String(body.insight).trim().slice(0, 420) || String(existing.insight)
        : String(existing.insight);
    const noteContext =
      body.context !== undefined
        ? String(body.context).trim().slice(0, 800)
        : String(existing.context || "");
    const theme =
      body.theme !== undefined && VALID_EPIPHANY_THEMES.has(body.theme)
        ? body.theme
        : String(existing.theme || "perspective");
    const pinned =
      body.pinned !== undefined ? (body.pinned ? 1 : 0) : Number(existing.pinned);
    const archived =
      body.archived !== undefined ? (body.archived ? 1 : 0) : Number(existing.archived || 0);

    sqlite
      .prepare(
        "UPDATE epiphanies SET insight = ?, context = ?, theme = ?, pinned = ?, archived = ? WHERE id = ?"
      )
      .run(insight, noteContext, theme, pinned, archived, id);

    return NextResponse.json({
      updated: true,
      id,
      pinned: pinned === 1,
      archived: archived === 1,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update epiphany" },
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
    const sqlite = getSqlite();
    sqlite.prepare("DELETE FROM epiphanies WHERE id = ?").run(id);
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete epiphany" },
      { status: 500 }
    );
  }
}
