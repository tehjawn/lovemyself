import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import type { YearbookEntry } from "@/modules/yearbook/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sqlite = getSqlite();
    const rows = sqlite
      .prepare("SELECT year, payload_json FROM yearbook_entries ORDER BY year DESC")
      .all() as { year: number; payload_json: string }[];

    const entries: Record<string, YearbookEntry> = {};
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.payload_json) as YearbookEntry;
        if (parsed && Number.isFinite(Number(row.year))) {
          entries[String(row.year)] = parsed;
        }
      } catch {
        // skip malformed row
      }
    }

    return NextResponse.json({ entries });
  } catch (err) {
    console.error("GET /api/yearbook error:", err);
    return NextResponse.json(
      { error: "Could not read yearbook entries." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as { entry?: YearbookEntry };
    const entry = body?.entry;
    const year = Number(entry?.year);

    if (!entry || !Number.isFinite(year) || year < 1950 || year > 2150) {
      return NextResponse.json(
        { error: "A valid yearbook entry and year are required." },
        { status: 400 }
      );
    }

    const safeYear = Math.floor(year);
    const now = new Date().toISOString();
    const normalized: YearbookEntry = {
      ...entry,
      year: safeYear,
      createdAt: entry.createdAt || now,
      updatedAt: entry.updatedAt || now,
    };

    const sqlite = getSqlite();
    sqlite
      .prepare(
        `INSERT INTO yearbook_entries (year, payload_json, created_at, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(year) DO UPDATE SET
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(safeYear, JSON.stringify(normalized), normalized.createdAt, normalized.updatedAt);

    return NextResponse.json({ ok: true, year: safeYear });
  } catch (err) {
    console.error("PUT /api/yearbook error:", err);
    return NextResponse.json(
      { error: "Could not save yearbook entry." },
      { status: 500 }
    );
  }
}
