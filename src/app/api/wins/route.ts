import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import type { SmallWinRecord } from "@/types/mirror";

export const dynamic = "force-dynamic";

const VALID_STICKERS = new Set<SmallWinRecord["sticker"]>([
  "daisy",
  "smiley",
  "sprout",
  "star",
  "heart",
  "sun",
  "cloud",
  "tulip",
]);

function ensureWinsTable() {
  const sqlite = getSqlite();
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS small_wins (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      sticker TEXT NOT NULL DEFAULT 'daisy',
      win_date TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);
  return sqlite;
}

function listWins(): SmallWinRecord[] {
  const sqlite = ensureWinsTable();
  const rows = sqlite
    .prepare(
      "SELECT * FROM small_wins ORDER BY pinned DESC, win_date DESC, created_at DESC LIMIT 400"
    )
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    note: String(r.note || ""),
    sticker: VALID_STICKERS.has(String(r.sticker) as SmallWinRecord["sticker"])
      ? (String(r.sticker) as SmallWinRecord["sticker"])
      : "daisy",
    winDate: String(r.win_date),
    pinned: Number(r.pinned) === 1,
    createdAt: String(r.created_at),
  }));
}

export async function GET() {
  try {
    return NextResponse.json({ wins: listWins() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load small wins" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      note?: string;
      sticker?: SmallWinRecord["sticker"];
      winDate?: string;
    };

    const title = String(body.title || "").trim().slice(0, 220);
    if (!title) {
      return NextResponse.json({ error: "Please write a small win first." }, { status: 400 });
    }

    const note = String(body.note || "").trim().slice(0, 600);
    const sticker: SmallWinRecord["sticker"] =
      body.sticker && VALID_STICKERS.has(body.sticker) ? body.sticker : "daisy";
    const now = new Date().toISOString();
    const winDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.winDate || ""))
      ? String(body.winDate)
      : now.slice(0, 10);

    const sqlite = ensureWinsTable();
    const id = crypto.randomUUID();
    sqlite
      .prepare(
        `
      INSERT INTO small_wins (id, title, note, sticker, win_date, pinned, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?)
    `
      )
      .run(id, title, note, sticker, winDate, now);

    const wins = listWins();
    const created = wins.find((w) => w.id === id) || wins[0];
    return NextResponse.json({ win: created, wins }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save small win" },
      { status: 500 }
    );
  }
}
