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
      pinned?: boolean;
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

    sqlite
      .prepare(
        "UPDATE epiphanies SET insight = ?, context = ?, theme = ?, pinned = ? WHERE id = ?"
      )
      .run(insight, noteContext, theme, pinned, id);

    return NextResponse.json({ updated: true, id, pinned: pinned === 1 });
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
