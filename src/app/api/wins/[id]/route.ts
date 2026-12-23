import { NextResponse } from "next/server";
import { getSqlite } from "@/db";

export const dynamic = "force-dynamic";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const sqlite = getSqlite();
    const existing = sqlite
      .prepare("SELECT pinned FROM small_wins WHERE id = ?")
      .get(id) as { pinned: number } | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Win not found" }, { status: 404 });
    }

    const nextPinned = existing.pinned === 1 ? 0 : 1;
    sqlite
      .prepare("UPDATE small_wins SET pinned = ? WHERE id = ?")
      .run(nextPinned, id);

    return NextResponse.json({ id, pinned: nextPinned === 1 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update win" },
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
    sqlite.prepare("DELETE FROM small_wins WHERE id = ?").run(id);
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete win" },
      { status: 500 }
    );
  }
}
