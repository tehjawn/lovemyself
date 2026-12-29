import crypto from "crypto";
import { getSqlite } from "@/db";
import type { PartnerSpeaker, PersonalNames } from "@/lib/appSpace";
import type { CouplesPillarId } from "@/modules/couples/pillars";
import type {
  CouplesAppreciationRecord,
  CouplesAssessmentRecord,
  CouplesDataBundle,
  CouplesLoopRecord,
  CouplesLoopStage,
  CouplesPassRevealRecord,
  CouplesPracticeRecord,
  CouplesPulseRecord,
  CouplesSpaceRecord,
  CouplesSpaceStatus,
  CouplesSpaceSummary,
  CouplesSpaceSyncBundle,
  CouplesTalkMessage,
  CouplesTalkSession,
} from "@/modules/couples/types";
import type { WinStickerId } from "@/components/WinStickers";
import type { SoftSpotEmblemId } from "@/types/mirror";

const ensuredConnections = new WeakSet<object>();

const SCOPED_TABLES = [
  "couples_pulses",
  "couples_assessments",
  "couples_appreciations",
  "couples_loops",
  "couples_practice",
  "couples_talk_sessions",
  "couples_pass_reveals",
] as const;

function addColumnIfMissing(
  sqlite: ReturnType<typeof getSqlite>,
  table: string,
  column: string,
  definition: string
) {
  try {
    const cols = sqlite
      .prepare(`PRAGMA table_info(${table})`)
      .all() as { name: string }[];
    if (!cols.some((c) => c.name === column)) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  } catch {
    // non-fatal
  }
}

export function ensureCouplesTables() {
  const sqlite = getSqlite();
  if (ensuredConnections.has(sqlite)) {
    return sqlite;
  }
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS couples_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      my_name TEXT NOT NULL DEFAULT '',
      partner_name TEXT NOT NULL DEFAULT '',
      active_space_id TEXT NOT NULL DEFAULT 'default',
      ourselves_hidden INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS couples_spaces (
      id TEXT PRIMARY KEY,
      partner_name TEXT NOT NULL DEFAULT '',
      label TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      archived_at TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_couples_spaces_status ON couples_spaces(status, updated_at DESC);

    CREATE TABLE IF NOT EXISTS couples_pulses (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL DEFAULT 'default',
      entry_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      speaker TEXT NOT NULL DEFAULT 'together',
      connection_score INTEGER NOT NULL DEFAULT 3,
      tags_json TEXT NOT NULL DEFAULT '[]',
      gratitude_note TEXT NOT NULL DEFAULT '',
      need_note TEXT NOT NULL DEFAULT '',
      loop_ids_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE INDEX IF NOT EXISTS idx_couples_pulses_created ON couples_pulses(created_at DESC);

    CREATE TABLE IF NOT EXISTS couples_assessments (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL DEFAULT 'default',
      created_at TEXT NOT NULL,
      speaker TEXT NOT NULL DEFAULT 'together',
      overall_score INTEGER NOT NULL,
      pillar_scores_json TEXT NOT NULL,
      answers_json TEXT NOT NULL,
      archetype_name TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_couples_assessments_created ON couples_assessments(created_at DESC);

    CREATE TABLE IF NOT EXISTS couples_appreciations (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL DEFAULT 'default',
      author TEXT NOT NULL DEFAULT 'together',
      title TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      sticker TEXT NOT NULL DEFAULT 'daisy',
      entry_date TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_couples_appreciations_order ON couples_appreciations(pinned DESC, created_at DESC);

    CREATE TABLE IF NOT EXISTS couples_loops (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL DEFAULT 'default',
      title TEXT NOT NULL,
      emblem TEXT NOT NULL DEFAULT 'pebble',
      stage TEXT NOT NULL DEFAULT 'active',
      pause_signal TEXT NOT NULL DEFAULT '',
      partner_a_feels TEXT NOT NULL DEFAULT '',
      partner_b_feels TEXT NOT NULL DEFAULT '',
      repair_ritual TEXT NOT NULL DEFAULT '',
      pillar TEXT,
      came_up_count INTEGER NOT NULL DEFAULT 0,
      repaired_count INTEGER NOT NULL DEFAULT 0,
      last_repaired_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_couples_loops_updated ON couples_loops(updated_at DESC);

    CREATE TABLE IF NOT EXISTS couples_practice (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL DEFAULT 'default',
      scenario_id TEXT NOT NULL,
      scenario_title TEXT NOT NULL,
      pillar TEXT NOT NULL,
      score INTEGER NOT NULL,
      feeling TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_couples_practice_created ON couples_practice(created_at DESC);

    CREATE TABLE IF NOT EXISTS couples_talk_sessions (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL DEFAULT 'default',
      title TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'reflect',
      include_context INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_couples_talk_sessions_updated ON couples_talk_sessions(updated_at DESC);

    CREATE TABLE IF NOT EXISTS couples_talk_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES couples_talk_sessions(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      speaker TEXT NOT NULL DEFAULT 'together',
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_couples_talk_messages_session ON couples_talk_messages(session_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS couples_pass_reveals (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL DEFAULT 'default',
      entry_date TEXT NOT NULL,
      prompt_id TEXT NOT NULL,
      prompt_text TEXT NOT NULL,
      partner_a_answer TEXT NOT NULL,
      partner_b_answer TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_couples_pass_reveals_created ON couples_pass_reveals(created_at DESC);
  `);

  // Safe additive migrations for existing databases created prior to multi-space support
  addColumnIfMissing(
    sqlite,
    "couples_profile",
    "active_space_id",
    "TEXT NOT NULL DEFAULT 'default'"
  );
  addColumnIfMissing(
    sqlite,
    "couples_profile",
    "ourselves_hidden",
    "INTEGER NOT NULL DEFAULT 0"
  );
  for (const tbl of SCOPED_TABLES) {
    addColumnIfMissing(sqlite, tbl, "space_id", "TEXT NOT NULL DEFAULT 'default'");
    try {
      sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_${tbl}_space ON ${tbl}(space_id)`);
    } catch {
      // non-fatal
    }
  }
  try {
    sqlite.exec(`
      CREATE INDEX IF NOT EXISTS idx_couples_assessments_space_created ON couples_assessments(space_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_couples_pulses_space_created ON couples_pulses(space_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_couples_appreciations_space_pinned_created ON couples_appreciations(space_id, pinned DESC, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_couples_loops_space_updated ON couples_loops(space_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_couples_practice_space_created ON couples_practice_sessions(space_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_couples_talk_space_created ON couples_talk_messages(space_id, created_at ASC);
    `);
  } catch {
    // non-fatal
  }

  // Bootstrap default space if none exist yet (preserving any legacy partner_name and rows)
  const spaceCount = sqlite
    .prepare("SELECT COUNT(*) as count FROM couples_spaces")
    .get() as { count: number };

  if (spaceCount.count === 0) {
    const profileRow = sqlite
      .prepare("SELECT partner_name, ourselves_hidden FROM couples_profile WHERE id = 1")
      .get() as { partner_name?: string; ourselves_hidden?: number } | undefined;

    const legacyPartner = profileRow?.partner_name ? String(profileRow.partner_name).trim() : "";
    const hidden = Number(profileRow?.ourselves_hidden || 0) === 1;

    // Only seed a default space if not explicitly hidden with zero spaces
    if (!hidden) {
      const now = new Date().toISOString();
      sqlite
        .prepare(
          `
          INSERT OR IGNORE INTO couples_spaces (
            id, partner_name, label, status, created_at, archived_at, updated_at
          ) VALUES ('default', ?, '', 'active', ?, NULL, ?)
        `
        )
        .run(legacyPartner, now, now);
    }
  }

  ensuredConnections.add(sqlite);
  return sqlite;
}

function safeJson<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw || "")) as T;
  } catch {
    return fallback;
  }
}

function cleanSpeaker(v: unknown): PartnerSpeaker {
  if (v === "partner_a" || v === "partner_b") return v;
  return "together";
}

function rowToSpaceRecord(r: Record<string, unknown>): CouplesSpaceRecord {
  const status: CouplesSpaceStatus = r.status === "archived" ? "archived" : "active";
  return {
    id: String(r.id),
    partnerName: String(r.partner_name || ""),
    label: String(r.label || ""),
    status,
    createdAt: String(r.created_at),
    archivedAt: r.archived_at ? String(r.archived_at) : null,
    updatedAt: String(r.updated_at),
  };
}

function ensureProfileRow(sqlite: ReturnType<typeof getSqlite>) {
  const now = new Date().toISOString();
  sqlite
    .prepare(
      `
      INSERT OR IGNORE INTO couples_profile (
        id, my_name, partner_name, active_space_id, ourselves_hidden, updated_at
      ) VALUES (1, '', '', 'default', 0, ?)
    `
    )
    .run(now);
}

export function getCouplesSettingsDb(): {
  myName: string;
  activeSpaceId: string;
  ourselvesHidden: boolean;
} {
  const sqlite = ensureCouplesTables();
  const row = sqlite
    .prepare(
      "SELECT my_name, active_space_id, ourselves_hidden FROM couples_profile WHERE id = 1"
    )
    .get() as
    | { my_name?: string; active_space_id?: string; ourselves_hidden?: number }
    | undefined;

  let activeSpaceId = row?.active_space_id ? String(row.active_space_id) : "default";
  const ourselvesHidden = Number(row?.ourselves_hidden || 0) === 1;

  // Verify activeSpaceId points to an active space if one exists
  const activeSpace = sqlite
    .prepare("SELECT id FROM couples_spaces WHERE id = ? AND status = 'active'")
    .get(activeSpaceId) as { id: string } | undefined;

  if (!activeSpace) {
    const fallback = sqlite
      .prepare("SELECT id FROM couples_spaces WHERE status = 'active' ORDER BY updated_at DESC LIMIT 1")
      .get() as { id: string } | undefined;
    activeSpaceId = fallback ? fallback.id : "";
  }

  return {
    myName: row?.my_name ? String(row.my_name) : "",
    activeSpaceId,
    ourselvesHidden,
  };
}

export function listCouplesSpacesDb(): CouplesSpaceSummary[] {
  const sqlite = ensureCouplesTables();
  const rows = sqlite
    .prepare(
      "SELECT * FROM couples_spaces ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END ASC, updated_at DESC"
    )
    .all() as Record<string, unknown>[];

  const countBySpace = (table: string): Map<string, number> => {
    const map = new Map<string, number>();
    const counts = sqlite
      .prepare(`SELECT space_id, COUNT(*) as c FROM ${table} GROUP BY space_id`)
      .all() as { space_id: string; c: number }[];
    for (const row of counts) {
      map.set(String(row.space_id || "default"), Number(row.c) || 0);
    }
    return map;
  };

  const pulsesMap = countBySpace("couples_pulses");
  const assessMap = countBySpace("couples_assessments");
  const appMap = countBySpace("couples_appreciations");
  const loopMap = countBySpace("couples_loops");
  const pracMap = countBySpace("couples_practice");
  const revMap = countBySpace("couples_pass_reveals");
  const talkMap = countBySpace("couples_talk_sessions");

  return rows.map((r) => {
    const rec = rowToSpaceRecord(r);
    return {
      ...rec,
      counts: {
        pulses: pulsesMap.get(rec.id) || 0,
        assessments: assessMap.get(rec.id) || 0,
        appreciations: appMap.get(rec.id) || 0,
        loops: loopMap.get(rec.id) || 0,
        practiceSessions: pracMap.get(rec.id) || 0,
        passReveals: revMap.get(rec.id) || 0,
        talkSessions: talkMap.get(rec.id) || 0,
      },
    };
  });
}

export function getCouplesSpaceDb(spaceId: string): CouplesSpaceRecord | null {
  const sqlite = ensureCouplesTables();
  const row = sqlite
    .prepare("SELECT * FROM couples_spaces WHERE id = ?")
    .get(spaceId) as Record<string, unknown> | undefined;
  return row ? rowToSpaceRecord(row) : null;
}

export function resolveActiveSpaceId(requestedSpaceId?: string | null): string {
  const sqlite = ensureCouplesTables();
  if (requestedSpaceId) {
    const found = sqlite
      .prepare("SELECT id FROM couples_spaces WHERE id = ?")
      .get(requestedSpaceId) as { id: string } | undefined;
    if (found) return found.id;
  }
  const settings = getCouplesSettingsDb();
  if (settings.activeSpaceId) return settings.activeSpaceId;

  // If no active space exists, create one on demand only if not explicitly empty
  const anyActive = sqlite
    .prepare("SELECT id FROM couples_spaces WHERE status = 'active' ORDER BY updated_at DESC LIMIT 1")
    .get() as { id: string } | undefined;
  return anyActive?.id || "";
}

export function getCouplesProfileDb(spaceId?: string | null): PersonalNames {
  const sqlite = ensureCouplesTables();
  const settings = getCouplesSettingsDb();
  const resolvedId = resolveActiveSpaceId(spaceId);
  const space = resolvedId ? getCouplesSpaceDb(resolvedId) : null;
  if (space) {
    return {
      myName: settings.myName,
      partnerName: space.partnerName,
    };
  }
  const row = sqlite
    .prepare("SELECT my_name, partner_name FROM couples_profile WHERE id = 1")
    .get() as { my_name?: string; partner_name?: string } | undefined;
  return {
    myName: row?.my_name ? String(row.my_name) : "",
    partnerName: "",
  };
}

export function saveCouplesProfileDb(
  next: PersonalNames,
  options?: { spaceId?: string | null; updatePartner?: boolean }
): PersonalNames {
  const sqlite = ensureCouplesTables();
  ensureProfileRow(sqlite);
  const myName = String(next.myName || "").trim().slice(0, 32);
  const partnerName = String(next.partnerName || "").trim().slice(0, 32);
  const now = new Date().toISOString();

  const shouldUpdatePartner = options?.updatePartner !== false;
  const resolvedId = resolveActiveSpaceId(options?.spaceId);

  if (shouldUpdatePartner && resolvedId) {
    sqlite
      .prepare("UPDATE couples_spaces SET partner_name = ?, updated_at = ? WHERE id = ?")
      .run(partnerName, now, resolvedId);
    sqlite
      .prepare(
        "UPDATE couples_profile SET my_name = ?, partner_name = ?, updated_at = ? WHERE id = 1"
      )
      .run(myName, partnerName, now);
    return { myName, partnerName };
  }

  sqlite
    .prepare("UPDATE couples_profile SET my_name = ?, updated_at = ? WHERE id = 1")
    .run(myName, now);

  const activeSpace = resolvedId ? getCouplesSpaceDb(resolvedId) : null;
  return {
    myName,
    partnerName: activeSpace?.partnerName || "",
  };
}

export function setActiveCouplesSpaceDb(spaceId: string) {
  const sqlite = ensureCouplesTables();
  ensureProfileRow(sqlite);
  const space = getCouplesSpaceDb(spaceId);
  if (!space) return null;
  const now = new Date().toISOString();
  sqlite
    .prepare(
      `
      UPDATE couples_profile
      SET active_space_id = ?, partner_name = ?, ourselves_hidden = 0, updated_at = ?
      WHERE id = 1
    `
    )
    .run(space.id, space.partnerName, now);
  return space;
}

export function setOurselvesHiddenDb(hidden: boolean) {
  const sqlite = ensureCouplesTables();
  ensureProfileRow(sqlite);
  const now = new Date().toISOString();
  sqlite
    .prepare("UPDATE couples_profile SET ourselves_hidden = ?, updated_at = ? WHERE id = 1")
    .run(hidden ? 1 : 0, now);

  // If unhiding and there are no active spaces yet, create a clean default space
  if (!hidden) {
    const active = sqlite
      .prepare("SELECT id FROM couples_spaces WHERE status = 'active' LIMIT 1")
      .get() as { id: string } | undefined;
    if (!active) {
      createCouplesSpaceDb({ partnerName: "", label: "", makeActive: true });
    }
  }
}

export function createCouplesSpaceDb(input: {
  partnerName?: string;
  label?: string;
  makeActive?: boolean;
}): CouplesSpaceRecord {
  const sqlite = ensureCouplesTables();
  ensureProfileRow(sqlite);
  const id = `space-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const partnerName = String(input.partnerName || "").trim().slice(0, 32);
  const label = String(input.label || "").trim().slice(0, 32);

  sqlite
    .prepare(
      `
      INSERT INTO couples_spaces (
        id, partner_name, label, status, created_at, archived_at, updated_at
      ) VALUES (?, ?, ?, 'active', ?, NULL, ?)
    `
    )
    .run(id, partnerName, label, now, now);

  if (input.makeActive !== false) {
    sqlite
      .prepare(
        `
        UPDATE couples_profile
        SET active_space_id = ?, partner_name = ?, ourselves_hidden = 0, updated_at = ?
        WHERE id = 1
      `
      )
      .run(id, partnerName, now);
  }

  return {
    id,
    partnerName,
    label,
    status: "active",
    createdAt: now,
    archivedAt: null,
    updatedAt: now,
  };
}

export function updateCouplesSpaceDb(
  spaceId: string,
  patch: { partnerName?: string; label?: string }
): CouplesSpaceRecord | null {
  const sqlite = ensureCouplesTables();
  const existing = getCouplesSpaceDb(spaceId);
  if (!existing) return null;
  const now = new Date().toISOString();
  const nextPartner =
    patch.partnerName !== undefined
      ? String(patch.partnerName).trim().slice(0, 32)
      : existing.partnerName;
  const nextLabel =
    patch.label !== undefined ? String(patch.label).trim().slice(0, 32) : existing.label;

  sqlite
    .prepare(
      "UPDATE couples_spaces SET partner_name = ?, label = ?, updated_at = ? WHERE id = ?"
    )
    .run(nextPartner, nextLabel, now, spaceId);

  const settings = getCouplesSettingsDb();
  if (settings.activeSpaceId === spaceId) {
    ensureProfileRow(sqlite);
    sqlite
      .prepare("UPDATE couples_profile SET partner_name = ?, updated_at = ? WHERE id = 1")
      .run(nextPartner, now);
  }

  return getCouplesSpaceDb(spaceId);
}

export function archiveCouplesSpaceDb(spaceId: string) {
  const sqlite = ensureCouplesTables();
  ensureProfileRow(sqlite);
  const now = new Date().toISOString();
  sqlite
    .prepare(
      "UPDATE couples_spaces SET status = 'archived', archived_at = ?, updated_at = ? WHERE id = ?"
    )
    .run(now, now, spaceId);

  const settings = getCouplesSettingsDb();
  if (settings.activeSpaceId === spaceId || !settings.activeSpaceId) {
    const nextActive = sqlite
      .prepare(
        "SELECT id, partner_name FROM couples_spaces WHERE status = 'active' ORDER BY updated_at DESC LIMIT 1"
      )
      .get() as { id: string; partner_name: string } | undefined;

    if (nextActive) {
      sqlite
        .prepare(
          "UPDATE couples_profile SET active_space_id = ?, partner_name = ?, updated_at = ? WHERE id = 1"
        )
        .run(nextActive.id, nextActive.partner_name || "", now);
    } else {
      // No active relationship spaces left: gently pause/hide LoveOurselves
      sqlite
        .prepare(
          "UPDATE couples_profile SET active_space_id = '', partner_name = '', ourselves_hidden = 1, updated_at = ? WHERE id = 1"
        )
        .run(now);
    }
  }
}

export function restoreCouplesSpaceDb(spaceId: string, makeActive = true) {
  const sqlite = ensureCouplesTables();
  ensureProfileRow(sqlite);
  const existing = getCouplesSpaceDb(spaceId);
  if (!existing) return null;
  const now = new Date().toISOString();
  sqlite
    .prepare(
      "UPDATE couples_spaces SET status = 'active', archived_at = NULL, updated_at = ? WHERE id = ?"
    )
    .run(now, spaceId);

  if (makeActive) {
    sqlite
      .prepare(
        "UPDATE couples_profile SET active_space_id = ?, partner_name = ?, ourselves_hidden = 0, updated_at = ? WHERE id = 1"
      )
      .run(spaceId, existing.partnerName, now);
  }
  return getCouplesSpaceDb(spaceId);
}

export function deleteCouplesSpaceDb(spaceId: string) {
  const sqlite = ensureCouplesTables();
  ensureProfileRow(sqlite);
  const now = new Date().toISOString();

  const tx = sqlite.transaction(() => {
    for (const tbl of SCOPED_TABLES) {
      sqlite.prepare(`DELETE FROM ${tbl} WHERE space_id = ?`).run(spaceId);
    }
    sqlite.prepare("DELETE FROM couples_spaces WHERE id = ?").run(spaceId);

    const nextActive = sqlite
      .prepare(
        "SELECT id, partner_name FROM couples_spaces WHERE status = 'active' ORDER BY updated_at DESC LIMIT 1"
      )
      .get() as { id: string; partner_name: string } | undefined;

    const currentProfile = sqlite
      .prepare("SELECT active_space_id FROM couples_profile WHERE id = 1")
      .get() as { active_space_id?: string } | undefined;

    if (!nextActive) {
      sqlite
        .prepare(
          "UPDATE couples_profile SET active_space_id = '', partner_name = '', ourselves_hidden = 1, updated_at = ? WHERE id = 1"
        )
        .run(now);
    } else if (currentProfile?.active_space_id === spaceId) {
      sqlite
        .prepare(
          "UPDATE couples_profile SET active_space_id = ?, partner_name = ?, updated_at = ? WHERE id = 1"
        )
        .run(nextActive.id, nextActive.partner_name || "", now);
    }
  });

  tx();
  try {
    sqlite.pragma("wal_checkpoint(TRUNCATE)");
  } catch {
    // non-fatal
  }
}

export function listCouplesBundleDb(requestedSpaceId?: string | null): CouplesDataBundle {
  const sqlite = ensureCouplesTables();
  const settings = getCouplesSettingsDb();
  const spaces = listCouplesSpacesDb();
  const resolvedId = resolveActiveSpaceId(requestedSpaceId);
  const space = resolvedId ? getCouplesSpaceDb(resolvedId) : null;

  if (!resolvedId) {
    return {
      spaceId: "",
      space: null,
      spaces,
      ourselvesHidden: settings.ourselvesHidden,
      profile: { myName: settings.myName, partnerName: "" },
      pulses: [],
      assessments: [],
      appreciations: [],
      loops: [],
      practiceSessions: [],
      passReveals: [],
    };
  }

  const pulses = (
    sqlite
      .prepare(
        "SELECT * FROM couples_pulses WHERE space_id = ? ORDER BY created_at DESC LIMIT 80"
      )
      .all(resolvedId) as Record<string, unknown>[]
  ).map<CouplesPulseRecord>((r) => ({
    id: String(r.id),
    entryDate: String(r.entry_date),
    createdAt: String(r.created_at),
    speaker: cleanSpeaker(r.speaker),
    connectionScore: Number(r.connection_score) || 3,
    tags: safeJson<string[]>(r.tags_json, []),
    gratitudeNote: String(r.gratitude_note || ""),
    needNote: String(r.need_note || ""),
    loopIds: safeJson<string[]>(r.loop_ids_json, []),
  }));

  const assessments = (
    sqlite
      .prepare(
        "SELECT * FROM couples_assessments WHERE space_id = ? ORDER BY created_at DESC LIMIT 40"
      )
      .all(resolvedId) as Record<string, unknown>[]
  ).map<CouplesAssessmentRecord>((r) => ({
    id: String(r.id),
    createdAt: String(r.created_at),
    speaker: cleanSpeaker(r.speaker),
    overallScore: Number(r.overall_score) || 0,
    pillarScores: safeJson<Record<CouplesPillarId, number>>(
      r.pillar_scores_json,
      {} as Record<CouplesPillarId, number>
    ),
    answers: safeJson<Record<number, number>>(r.answers_json, {}),
    archetypeName: String(r.archetype_name || ""),
  }));

  const appreciations = (
    sqlite
      .prepare(
        "SELECT * FROM couples_appreciations WHERE space_id = ? ORDER BY pinned DESC, created_at DESC LIMIT 120"
      )
      .all(resolvedId) as Record<string, unknown>[]
  ).map<CouplesAppreciationRecord>((r) => ({
    id: String(r.id),
    author: cleanSpeaker(r.author),
    title: String(r.title),
    note: String(r.note || ""),
    sticker: (String(r.sticker || "daisy") as WinStickerId) || "daisy",
    entryDate: String(r.entry_date),
    pinned: Number(r.pinned) === 1,
    createdAt: String(r.created_at),
  }));

  const loops = (
    sqlite
      .prepare(
        "SELECT * FROM couples_loops WHERE space_id = ? ORDER BY updated_at DESC LIMIT 60"
      )
      .all(resolvedId) as Record<string, unknown>[]
  ).map<CouplesLoopRecord>((r) => ({
    id: String(r.id),
    title: String(r.title),
    emblem: (String(r.emblem || "pebble") as SoftSpotEmblemId) || "pebble",
    stage:
      r.stage === "noticing" || r.stage === "steadier"
        ? (r.stage as CouplesLoopStage)
        : "active",
    pauseSignal: String(r.pause_signal || ""),
    partnerAFeels: String(r.partner_a_feels || ""),
    partnerBFeels: String(r.partner_b_feels || ""),
    repairRitual: String(r.repair_ritual || ""),
    pillar: r.pillar ? (String(r.pillar) as CouplesPillarId) : null,
    cameUpCount: Number(r.came_up_count) || 0,
    repairedCount: Number(r.repaired_count) || 0,
    lastRepairedAt: r.last_repaired_at ? String(r.last_repaired_at) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));

  const practiceSessions = (
    sqlite
      .prepare(
        "SELECT * FROM couples_practice WHERE space_id = ? ORDER BY created_at DESC LIMIT 60"
      )
      .all(resolvedId) as Record<string, unknown>[]
  ).map<CouplesPracticeRecord>((r) => ({
    id: String(r.id),
    scenarioId: String(r.scenario_id),
    scenarioTitle: String(r.scenario_title),
    pillar: String(r.pillar) as CouplesPillarId,
    score: Number(r.score) || 0,
    feeling: r.feeling ? String(r.feeling) : null,
    createdAt: String(r.created_at),
  }));

  const passReveals = (
    sqlite
      .prepare(
        "SELECT * FROM couples_pass_reveals WHERE space_id = ? ORDER BY created_at DESC LIMIT 60"
      )
      .all(resolvedId) as Record<string, unknown>[]
  ).map<CouplesPassRevealRecord>((r) => ({
    id: String(r.id),
    entryDate: String(r.entry_date),
    promptId: String(r.prompt_id),
    promptText: String(r.prompt_text),
    partnerAAnswer: String(r.partner_a_answer || ""),
    partnerBAnswer: String(r.partner_b_answer || ""),
    createdAt: String(r.created_at),
  }));

  return {
    spaceId: resolvedId,
    space,
    spaces,
    ourselvesHidden: settings.ourselvesHidden,
    profile: {
      myName: settings.myName,
      partnerName: space?.partnerName || "",
    },
    pulses,
    assessments,
    appreciations,
    loops,
    practiceSessions,
    passReveals,
  };
}

export function listAllCouplesSpacesForSyncDb(): CouplesSpaceSyncBundle[] {
  const spaces = listCouplesSpacesDb();
  return spaces.map((s) => {
    const b = listCouplesBundleDb(s.id);
    return {
      space: {
        id: s.id,
        partnerName: s.partnerName,
        label: s.label,
        status: s.status,
        createdAt: s.createdAt,
        archivedAt: s.archivedAt,
        updatedAt: s.updatedAt,
      },
      pulses: b.pulses,
      assessments: b.assessments,
      appreciations: b.appreciations,
      loops: b.loops,
      practiceSessions: b.practiceSessions,
      passReveals: b.passReveals,
    };
  });
}

function ensureWriteSpaceId(requestedSpaceId?: string | null): string {
  const resolved = resolveActiveSpaceId(requestedSpaceId);
  if (resolved) return resolved;
  const created = createCouplesSpaceDb({ partnerName: "", label: "", makeActive: true });
  return created.id;
}

export function addCouplesPulseDb(input: {
  spaceId?: string | null;
  speaker?: PartnerSpeaker;
  connectionScore?: number;
  tags?: string[];
  gratitudeNote?: string;
  needNote?: string;
  loopIds?: string[];
  entryDate?: string;
}): CouplesPulseRecord {
  const sqlite = ensureCouplesTables();
  const spaceId = ensureWriteSpaceId(input.spaceId);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const entryDate = (input.entryDate || now.slice(0, 10)).slice(0, 10);
  const speaker = cleanSpeaker(input.speaker);
  const connectionScore = Math.max(1, Math.min(5, Math.round(Number(input.connectionScore ?? 3))));
  const tags = Array.isArray(input.tags) ? input.tags.slice(0, 10).map(String) : [];
  const gratitudeNote = String(input.gratitudeNote || "").trim().slice(0, 400);
  const needNote = String(input.needNote || "").trim().slice(0, 400);
  const loopIds = Array.isArray(input.loopIds) ? input.loopIds.slice(0, 10).map(String) : [];

  sqlite
    .prepare(
      `
      INSERT INTO couples_pulses (
        id, space_id, entry_date, created_at, speaker, connection_score, tags_json,
        gratitude_note, need_note, loop_ids_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
      spaceId,
      entryDate,
      now,
      speaker,
      connectionScore,
      JSON.stringify(tags),
      gratitudeNote,
      needNote,
      JSON.stringify(loopIds)
    );

  // Gently bump came_up_count on any tagged loops in this space
  for (const loopId of loopIds) {
    sqlite
      .prepare(
        "UPDATE couples_loops SET came_up_count = came_up_count + 1, updated_at = ? WHERE id = ? AND space_id = ?"
      )
      .run(now, loopId, spaceId);
  }

  return {
    id,
    entryDate,
    createdAt: now,
    speaker,
    connectionScore,
    tags,
    gratitudeNote,
    needNote,
    loopIds,
  };
}

export function addCouplesAssessmentDb(input: {
  spaceId?: string | null;
  speaker?: PartnerSpeaker;
  overallScore: number;
  pillarScores: Record<CouplesPillarId, number>;
  answers: Record<number, number>;
  archetypeName: string;
}): CouplesAssessmentRecord {
  const sqlite = ensureCouplesTables();
  const spaceId = ensureWriteSpaceId(input.spaceId);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const speaker = cleanSpeaker(input.speaker);

  sqlite
    .prepare(
      `
      INSERT INTO couples_assessments (
        id, space_id, created_at, speaker, overall_score, pillar_scores_json, answers_json, archetype_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
      spaceId,
      now,
      speaker,
      Math.max(0, Math.min(100, Math.round(Number(input.overallScore || 0)))),
      JSON.stringify(input.pillarScores || {}),
      JSON.stringify(input.answers || {}),
      String(input.archetypeName || "")
    );

  return {
    id,
    createdAt: now,
    speaker,
    overallScore: Math.round(Number(input.overallScore || 0)),
    pillarScores: input.pillarScores,
    answers: input.answers,
    archetypeName: String(input.archetypeName || ""),
  };
}

export function addCouplesAppreciationDb(input: {
  spaceId?: string | null;
  author?: PartnerSpeaker;
  title: string;
  note?: string;
  sticker?: WinStickerId;
  entryDate?: string;
}): CouplesAppreciationRecord {
  const sqlite = ensureCouplesTables();
  const spaceId = ensureWriteSpaceId(input.spaceId);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const author = cleanSpeaker(input.author);
  const title = String(input.title || "").trim().slice(0, 220);
  const note = String(input.note || "").trim().slice(0, 500);
  const sticker = (input.sticker || "daisy") as WinStickerId;
  const entryDate = (input.entryDate || now.slice(0, 10)).slice(0, 10);

  sqlite
    .prepare(
      `
      INSERT INTO couples_appreciations (
        id, space_id, author, title, note, sticker, entry_date, pinned, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
    `
    )
    .run(id, spaceId, author, title, note, sticker, entryDate, now);

  return { id, author, title, note, sticker, entryDate, pinned: false, createdAt: now };
}

export function togglePinCouplesAppreciationDb(id: string) {
  const sqlite = ensureCouplesTables();
  sqlite
    .prepare(
      "UPDATE couples_appreciations SET pinned = CASE WHEN pinned = 1 THEN 0 ELSE 1 END WHERE id = ?"
    )
    .run(id);
}

export function deleteCouplesAppreciationDb(id: string) {
  const sqlite = ensureCouplesTables();
  sqlite.prepare("DELETE FROM couples_appreciations WHERE id = ?").run(id);
}

export function addCouplesLoopDb(input: {
  spaceId?: string | null;
  title: string;
  emblem?: SoftSpotEmblemId;
  stage?: CouplesLoopStage;
  pauseSignal?: string;
  partnerAFeels?: string;
  partnerBFeels?: string;
  repairRitual?: string;
  pillar?: CouplesPillarId | null;
}): CouplesLoopRecord {
  const sqlite = ensureCouplesTables();
  const spaceId = ensureWriteSpaceId(input.spaceId);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const title = String(input.title || "").trim().slice(0, 180);
  const emblem = (input.emblem || "pebble") as SoftSpotEmblemId;
  const stage: CouplesLoopStage =
    input.stage === "noticing" || input.stage === "steadier" ? input.stage : "active";
  const pauseSignal = String(input.pauseSignal || "").trim().slice(0, 260);
  const partnerAFeels = String(input.partnerAFeels || "").trim().slice(0, 260);
  const partnerBFeels = String(input.partnerBFeels || "").trim().slice(0, 260);
  const repairRitual = String(input.repairRitual || "").trim().slice(0, 320);
  const pillar = input.pillar || null;

  sqlite
    .prepare(
      `
      INSERT INTO couples_loops (
        id, space_id, title, emblem, stage, pause_signal, partner_a_feels, partner_b_feels,
        repair_ritual, pillar, came_up_count, repaired_count, last_repaired_at,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?, ?)
    `
    )
    .run(
      id,
      spaceId,
      title,
      emblem,
      stage,
      pauseSignal,
      partnerAFeels,
      partnerBFeels,
      repairRitual,
      pillar,
      now,
      now
    );

  return {
    id,
    title,
    emblem,
    stage,
    pauseSignal,
    partnerAFeels,
    partnerBFeels,
    repairRitual,
    pillar,
    cameUpCount: 0,
    repairedCount: 0,
    lastRepairedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateCouplesLoopDb(
  id: string,
  patch: {
    action?: "came_up" | "repaired";
    title?: string;
    emblem?: SoftSpotEmblemId;
    stage?: CouplesLoopStage;
    pauseSignal?: string;
    partnerAFeels?: string;
    partnerBFeels?: string;
    repairRitual?: string;
    pillar?: CouplesPillarId | null;
  }
) {
  const sqlite = ensureCouplesTables();
  const now = new Date().toISOString();
  if (patch.action === "came_up") {
    sqlite
      .prepare(
        "UPDATE couples_loops SET came_up_count = came_up_count + 1, updated_at = ? WHERE id = ?"
      )
      .run(now, id);
    return;
  }
  if (patch.action === "repaired") {
    sqlite
      .prepare(
        "UPDATE couples_loops SET repaired_count = repaired_count + 1, last_repaired_at = ?, updated_at = ? WHERE id = ?"
      )
      .run(now, now, id);
    return;
  }

  const existing = sqlite
    .prepare("SELECT * FROM couples_loops WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!existing) return;

  sqlite
    .prepare(
      `
      UPDATE couples_loops
      SET title = ?, emblem = ?, stage = ?, pause_signal = ?,
          partner_a_feels = ?, partner_b_feels = ?, repair_ritual = ?,
          pillar = ?, updated_at = ?
      WHERE id = ?
    `
    )
    .run(
      patch.title !== undefined ? String(patch.title).trim().slice(0, 180) : String(existing.title),
      patch.emblem !== undefined ? patch.emblem : String(existing.emblem),
      patch.stage !== undefined ? patch.stage : String(existing.stage),
      patch.pauseSignal !== undefined
        ? String(patch.pauseSignal).trim().slice(0, 260)
        : String(existing.pause_signal || ""),
      patch.partnerAFeels !== undefined
        ? String(patch.partnerAFeels).trim().slice(0, 260)
        : String(existing.partner_a_feels || ""),
      patch.partnerBFeels !== undefined
        ? String(patch.partnerBFeels).trim().slice(0, 260)
        : String(existing.partner_b_feels || ""),
      patch.repairRitual !== undefined
        ? String(patch.repairRitual).trim().slice(0, 320)
        : String(existing.repair_ritual || ""),
      patch.pillar !== undefined ? patch.pillar : (existing.pillar as string | null),
      now,
      id
    );
}

export function deleteCouplesLoopDb(id: string) {
  const sqlite = ensureCouplesTables();
  sqlite.prepare("DELETE FROM couples_loops WHERE id = ?").run(id);
}

export function addCouplesPracticeDb(input: {
  spaceId?: string | null;
  scenarioId: string;
  scenarioTitle: string;
  pillar: CouplesPillarId;
  score: number;
  feeling?: string | null;
}): CouplesPracticeRecord {
  const sqlite = ensureCouplesTables();
  const spaceId = ensureWriteSpaceId(input.spaceId);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  sqlite
    .prepare(
      `
      INSERT INTO couples_practice (
        id, space_id, scenario_id, scenario_title, pillar, score, feeling, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
      spaceId,
      String(input.scenarioId || ""),
      String(input.scenarioTitle || ""),
      String(input.pillar || "repair"),
      Math.max(0, Math.min(100, Math.round(Number(input.score || 0)))),
      input.feeling ? String(input.feeling) : null,
      now
    );
  return {
    id,
    scenarioId: String(input.scenarioId || ""),
    scenarioTitle: String(input.scenarioTitle || ""),
    pillar: input.pillar,
    score: Math.round(Number(input.score || 0)),
    feeling: input.feeling || null,
    createdAt: now,
  };
}

export function updateCouplesPracticeFeelingDb(id: string, feeling: string) {
  const sqlite = ensureCouplesTables();
  sqlite.prepare("UPDATE couples_practice SET feeling = ? WHERE id = ?").run(feeling, id);
}

export function addCouplesPassRevealDb(input: {
  spaceId?: string | null;
  promptId: string;
  promptText: string;
  partnerAAnswer: string;
  partnerBAnswer: string;
  entryDate?: string;
}): CouplesPassRevealRecord {
  const sqlite = ensureCouplesTables();
  const spaceId = ensureWriteSpaceId(input.spaceId);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const entryDate = (input.entryDate || now.slice(0, 10)).slice(0, 10);
  const promptId = String(input.promptId || "custom").slice(0, 64);
  const promptText = String(input.promptText || "").trim().slice(0, 280);
  const partnerAAnswer = String(input.partnerAAnswer || "").trim().slice(0, 600);
  const partnerBAnswer = String(input.partnerBAnswer || "").trim().slice(0, 600);

  sqlite
    .prepare(
      `
      INSERT INTO couples_pass_reveals (
        id, space_id, entry_date, prompt_id, prompt_text, partner_a_answer, partner_b_answer, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(id, spaceId, entryDate, promptId, promptText, partnerAAnswer, partnerBAnswer, now);

  return {
    id,
    entryDate,
    promptId,
    promptText,
    partnerAAnswer,
    partnerBAnswer,
    createdAt: now,
  };
}

export function deleteCouplesPassRevealDb(id: string) {
  const sqlite = ensureCouplesTables();
  sqlite.prepare("DELETE FROM couples_pass_reveals WHERE id = ?").run(id);
}

export function listCouplesTalkSessionsDb(requestedSpaceId?: string | null): CouplesTalkSession[] {
  const sqlite = ensureCouplesTables();
  const resolvedId = resolveActiveSpaceId(requestedSpaceId);
  if (!resolvedId) return [];
  const rows = sqlite
    .prepare(
      "SELECT * FROM couples_talk_sessions WHERE space_id = ? ORDER BY updated_at DESC LIMIT 40"
    )
    .all(resolvedId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    mode: r.mode === "rehearse" ? "rehearse" : "reflect",
    includeContext: Number(r.include_context) !== 0,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export function listCouplesTalkMessagesDb(sessionId: string): CouplesTalkMessage[] {
  const sqlite = ensureCouplesTables();
  const rows = sqlite
    .prepare(
      "SELECT * FROM couples_talk_messages WHERE session_id = ? ORDER BY created_at ASC LIMIT 200"
    )
    .all(sessionId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    sessionId: String(r.session_id),
    role: r.role === "assistant" ? "assistant" : "user",
    speaker: cleanSpeaker(r.speaker),
    content: String(r.content),
    createdAt: String(r.created_at),
  }));
}
