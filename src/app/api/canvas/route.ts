import { NextResponse } from "next/server";
import { getSqlite } from "@/db";

export const dynamic = "force-dynamic";

const CANVAS_SETTINGS_KEY = "mind_canvas_v1";

export async function GET() {
  try {
    const sqlite = getSqlite();
    const row = sqlite
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .get(CANVAS_SETTINGS_KEY) as { value: string } | undefined;

    if (!row) {
      return NextResponse.json({ canvas: null });
    }
    try {
      return NextResponse.json({ canvas: JSON.parse(row.value) });
    } catch {
      return NextResponse.json({ canvas: null });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load canvas" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as { canvas?: unknown };
    if (!body || typeof body.canvas !== "object" || body.canvas === null) {
      return NextResponse.json({ error: "Invalid canvas payload" }, { status: 400 });
    }
    const serialized = JSON.stringify(body.canvas);
    if (serialized.length > 500_000) {
      return NextResponse.json(
        { error: "Canvas payload too large" },
        { status: 413 }
      );
    }

    const sqlite = getSqlite();
    sqlite
      .prepare(
        "INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)"
      )
      .run(CANVAS_SETTINGS_KEY, serialized, new Date().toISOString());

    return NextResponse.json({ saved: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save canvas" },
      { status: 500 }
    );
  }
}
