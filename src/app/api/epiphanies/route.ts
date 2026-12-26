import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import {
  VALID_EPIPHANY_THEMES,
  type EpiphanyActivityCounts,
  type EpiphanyLibraryState,
} from "@/modules/epiphanies/library";
import type { EpiphanyRecord, EpiphanyThemeId } from "@/types/mirror";

export const dynamic = "force-dynamic";

const LIBRARY_STATE_KEY = "epiphany_library_state_v1";

function listEpiphanies(): EpiphanyRecord[] {
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare(
      "SELECT * FROM epiphanies ORDER BY pinned DESC, entry_date DESC, created_at DESC LIMIT 500"
    )
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    insight: String(r.insight),
    context: String(r.context || ""),
    theme: VALID_EPIPHANY_THEMES.has(String(r.theme) as EpiphanyThemeId)
      ? (String(r.theme) as EpiphanyThemeId)
      : "perspective",
    sourceAuthor: r.source_author ? String(r.source_author) : null,
    sourceLibraryId: r.source_library_id ? String(r.source_library_id) : null,
    entryDate: String(r.entry_date),
    pinned: Number(r.pinned) === 1,
    tendedCount: Number(r.tended_count) || 0,
    lastTendedAt: r.last_tended_at ? String(r.last_tended_at) : null,
    archived: Number(r.archived) === 1,
    createdAt: String(r.created_at),
  }));
}

function readLibraryState(): EpiphanyLibraryState {
  const sqlite = getSqlite();
  const row = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(LIBRARY_STATE_KEY) as { value: string } | undefined;

  if (!row) {
    return { unlockedIds: [], lastDailyTurnDate: null, browseAll: false };
  }
  try {
    const parsed = JSON.parse(row.value) as Partial<EpiphanyLibraryState>;
    return {
      unlockedIds: Array.isArray(parsed.unlockedIds)
        ? parsed.unlockedIds.map(String)
        : [],
      lastDailyTurnDate:
        typeof parsed.lastDailyTurnDate === "string"
          ? parsed.lastDailyTurnDate
          : null,
      browseAll: Boolean(parsed.browseAll),
    };
  } catch {
    return { unlockedIds: [], lastDailyTurnDate: null, browseAll: false };
  }
}

function saveLibraryState(next: EpiphanyLibraryState) {
  const sqlite = getSqlite();
  sqlite
    .prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)"
    )
    .run(LIBRARY_STATE_KEY, JSON.stringify(next), new Date().toISOString());
}

function getActivityCounts(): EpiphanyActivityCounts {
  const sqlite = getSqlite();
  const countTable = (sql: string): number => {
    try {
      const row = sqlite.prepare(sql).get() as { c: number } | undefined;
      return Number(row?.c || 0);
    } catch {
      return 0;
    }
  };
  return {
    checkIns: countTable("SELECT COUNT(*) as c FROM check_ins WHERE is_demo = 0"),
    wins: countTable("SELECT COUNT(*) as c FROM small_wins"),
    practice: countTable("SELECT COUNT(*) as c FROM practice_sessions"),
    assessments: countTable("SELECT COUNT(*) as c FROM maturity_assessments"),
    personalEpiphanies: countTable(
      "SELECT COUNT(*) as c FROM epiphanies WHERE source_library_id IS NULL"
    ),
  };
}

export async function GET() {
  try {
    return NextResponse.json({
      epiphanies: listEpiphanies(),
      libraryState: readLibraryState(),
      activityCounts: getActivityCounts(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load epiphanies" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      insight?: string;
      context?: string;
      theme?: EpiphanyThemeId;
      sourceAuthor?: string | null;
      sourceLibraryId?: string | null;
      entryDate?: string;
      pinned?: boolean;
      tendedCount?: number;
      lastTendedAt?: string | null;
    };

    const insight = String(body.insight || "").trim().slice(0, 420);
    if (!insight) {
      return NextResponse.json(
        { error: "Write a short epiphany or learning first." },
        { status: 400 }
      );
    }

    const context = String(body.context || "").trim().slice(0, 800);
    const theme: EpiphanyThemeId =
      body.theme && VALID_EPIPHANY_THEMES.has(body.theme)
        ? body.theme
        : "perspective";
    const sourceAuthor = body.sourceAuthor
      ? String(body.sourceAuthor).trim().slice(0, 120)
      : null;
    const sourceLibraryId = body.sourceLibraryId
      ? String(body.sourceLibraryId).trim().slice(0, 64)
      : null;
    const now = new Date().toISOString();
    const entryDate =
      body.entryDate && /^\d{4}-\d{2}-\d{2}$/.test(body.entryDate)
        ? body.entryDate
        : now.slice(0, 10);
    const pinned = body.pinned ? 1 : 0;
    const id = crypto.randomUUID();

    const sqlite = getSqlite();

    // Prevent accidental duplicate save of the exact same library card
    if (sourceLibraryId) {
      const dup = sqlite
        .prepare("SELECT id FROM epiphanies WHERE source_library_id = ?")
        .get(sourceLibraryId) as { id: string } | undefined;
      if (dup) {
        return NextResponse.json({
          epiphany: listEpiphanies().find((e) => e.id === dup.id) ?? null,
          epiphanies: listEpiphanies(),
          libraryState: readLibraryState(),
          activityCounts: getActivityCounts(),
        });
      }
    }

    const tendedCount =
      typeof body.tendedCount === "number" && Number.isFinite(body.tendedCount)
        ? Math.max(0, Math.min(999, Math.floor(body.tendedCount)))
        : 0;
    const lastTendedAt =
      typeof body.lastTendedAt === "string" && body.lastTendedAt
        ? body.lastTendedAt
        : tendedCount > 0
          ? now
          : null;

    sqlite
      .prepare(
        `
      INSERT INTO epiphanies (
        id, insight, context, theme, source_author, source_library_id, entry_date, pinned, tended_count, last_tended_at, archived, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `
      )
      .run(
        id,
        insight,
        context,
        theme,
        sourceAuthor,
        sourceLibraryId,
        entryDate,
        pinned,
        tendedCount,
        lastTendedAt,
        now
      );

    const epiphany: EpiphanyRecord = {
      id,
      insight,
      context,
      theme,
      sourceAuthor,
      sourceLibraryId,
      entryDate,
      pinned: pinned === 1,
      tendedCount,
      lastTendedAt,
      archived: false,
      createdAt: now,
    };

    return NextResponse.json(
      {
        epiphany,
        epiphanies: listEpiphanies(),
        libraryState: readLibraryState(),
        activityCounts: getActivityCounts(),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save epiphany" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: "turn_page" | "set_browse_all";
      libraryId?: string;
      usedDailyTurn?: boolean;
      todayKey?: string;
      browseAll?: boolean;
    };

    const current = readLibraryState();

    if (body.action === "set_browse_all") {
      const next: EpiphanyLibraryState = {
        ...current,
        browseAll: Boolean(body.browseAll),
      };
      saveLibraryState(next);
      return NextResponse.json({
        libraryState: next,
        activityCounts: getActivityCounts(),
      });
    }

    if (body.action === "turn_page" && body.libraryId) {
      const cleanId = String(body.libraryId).trim().slice(0, 64);
      const nextIds = current.unlockedIds.includes(cleanId)
        ? current.unlockedIds
        : [...current.unlockedIds, cleanId];
      const next: EpiphanyLibraryState = {
        ...current,
        unlockedIds: nextIds,
        lastDailyTurnDate:
          body.usedDailyTurn && body.todayKey
            ? String(body.todayKey).slice(0, 10)
            : current.lastDailyTurnDate,
      };
      saveLibraryState(next);
      return NextResponse.json({
        libraryState: next,
        activityCounts: getActivityCounts(),
      });
    }

    return NextResponse.json({ error: "Unsupported library action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update library state" },
      { status: 500 }
    );
  }
}
