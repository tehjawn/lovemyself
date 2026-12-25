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
  CouplesTalkMessage,
  CouplesTalkSession,
} from "@/modules/couples/types";
import type { WinStickerId } from "@/components/WinStickers";
import type { SoftSpotEmblemId } from "@/types/mirror";

const ensuredConnections = new WeakSet<object>();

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
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS couples_pulses (
      id TEXT PRIMARY KEY,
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
      entry_date TEXT NOT NULL,
      prompt_id TEXT NOT NULL,
      prompt_text TEXT NOT NULL,
      partner_a_answer TEXT NOT NULL,
      partner_b_answer TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_couples_pass_reveals_created ON couples_pass_reveals(created_at DESC);
  `);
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

export function getCouplesProfileDb(): PersonalNames {
  const sqlite = ensureCouplesTables();
  const row = sqlite
    .prepare("SELECT my_name, partner_name FROM couples_profile WHERE id = 1")
    .get() as { my_name?: string; partner_name?: string } | undefined;
  return {
    myName: row?.my_name ? String(row.my_name) : "",
    partnerName: row?.partner_name ? String(row.partner_name) : "",
  };
}

export function saveCouplesProfileDb(next: PersonalNames): PersonalNames {
  const sqlite = ensureCouplesTables();
  const myName = String(next.myName || "").trim().slice(0, 32);
  const partnerName = String(next.partnerName || "").trim().slice(0, 32);
  const now = new Date().toISOString();
  sqlite
    .prepare(
      `
      INSERT INTO couples_profile (id, my_name, partner_name, updated_at)
      VALUES (1, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        my_name = excluded.my_name,
        partner_name = excluded.partner_name,
        updated_at = excluded.updated_at
    `
    )
    .run(myName, partnerName, now);
  return { myName, partnerName };
}

export function listCouplesBundleDb(): CouplesDataBundle {
  const sqlite = ensureCouplesTables();

  const pulses = (
    sqlite
      .prepare("SELECT * FROM couples_pulses ORDER BY created_at DESC LIMIT 80")
      .all() as Record<string, unknown>[]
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
      .prepare("SELECT * FROM couples_assessments ORDER BY created_at DESC LIMIT 40")
      .all() as Record<string, unknown>[]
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
        "SELECT * FROM couples_appreciations ORDER BY pinned DESC, created_at DESC LIMIT 120"
      )
      .all() as Record<string, unknown>[]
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
      .prepare("SELECT * FROM couples_loops ORDER BY updated_at DESC LIMIT 60")
      .all() as Record<string, unknown>[]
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
      .prepare("SELECT * FROM couples_practice ORDER BY created_at DESC LIMIT 60")
      .all() as Record<string, unknown>[]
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
      .prepare("SELECT * FROM couples_pass_reveals ORDER BY created_at DESC LIMIT 60")
      .all() as Record<string, unknown>[]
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
    profile: getCouplesProfileDb(),
    pulses,
    assessments,
    appreciations,
    loops,
    practiceSessions,
    passReveals,
  };
}

export function addCouplesPulseDb(input: {
  speaker?: PartnerSpeaker;
  connectionScore?: number;
  tags?: string[];
  gratitudeNote?: string;
  needNote?: string;
  loopIds?: string[];
  entryDate?: string;
}): CouplesPulseRecord {
  const sqlite = ensureCouplesTables();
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
        id, entry_date, created_at, speaker, connection_score, tags_json,
        gratitude_note, need_note, loop_ids_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
      entryDate,
      now,
      speaker,
      connectionScore,
      JSON.stringify(tags),
      gratitudeNote,
      needNote,
      JSON.stringify(loopIds)
    );

  // Gently bump came_up_count on any tagged loops
  for (const loopId of loopIds) {
    sqlite
      .prepare(
        "UPDATE couples_loops SET came_up_count = came_up_count + 1, updated_at = ? WHERE id = ?"
      )
      .run(now, loopId);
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
  speaker?: PartnerSpeaker;
  overallScore: number;
  pillarScores: Record<CouplesPillarId, number>;
  answers: Record<number, number>;
  archetypeName: string;
}): CouplesAssessmentRecord {
  const sqlite = ensureCouplesTables();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const speaker = cleanSpeaker(input.speaker);

  sqlite
    .prepare(
      `
      INSERT INTO couples_assessments (
        id, created_at, speaker, overall_score, pillar_scores_json, answers_json, archetype_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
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
  author?: PartnerSpeaker;
  title: string;
  note?: string;
  sticker?: WinStickerId;
  entryDate?: string;
}): CouplesAppreciationRecord {
  const sqlite = ensureCouplesTables();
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
        id, author, title, note, sticker, entry_date, pinned, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    `
    )
    .run(id, author, title, note, sticker, entryDate, now);

  return { id, author, title, note, sticker, entryDate, pinned: false, createdAt: now };
}

export function togglePinCouplesAppreciationDb(id: string) {
  const sqlite = ensureCouplesTables();
  sqlite
    .prepare("UPDATE couples_appreciations SET pinned = CASE WHEN pinned = 1 THEN 0 ELSE 1 END WHERE id = ?")
    .run(id);
}

export function deleteCouplesAppreciationDb(id: string) {
  const sqlite = ensureCouplesTables();
  sqlite.prepare("DELETE FROM couples_appreciations WHERE id = ?").run(id);
}

export function addCouplesLoopDb(input: {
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
        id, title, emblem, stage, pause_signal, partner_a_feels, partner_b_feels,
        repair_ritual, pillar, came_up_count, repaired_count, last_repaired_at,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?, ?)
    `
    )
    .run(
      id,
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
  scenarioId: string;
  scenarioTitle: string;
  pillar: CouplesPillarId;
  score: number;
  feeling?: string | null;
}): CouplesPracticeRecord {
  const sqlite = ensureCouplesTables();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  sqlite
    .prepare(
      `
      INSERT INTO couples_practice (id, scenario_id, scenario_title, pillar, score, feeling, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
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
  promptId: string;
  promptText: string;
  partnerAAnswer: string;
  partnerBAnswer: string;
  entryDate?: string;
}): CouplesPassRevealRecord {
  const sqlite = ensureCouplesTables();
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
        id, entry_date, prompt_id, prompt_text, partner_a_answer, partner_b_answer, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(id, entryDate, promptId, promptText, partnerAAnswer, partnerBAnswer, now);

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

export function listCouplesTalkSessionsDb(): CouplesTalkSession[] {
  const sqlite = ensureCouplesTables();
  const rows = sqlite
    .prepare("SELECT * FROM couples_talk_sessions ORDER BY updated_at DESC LIMIT 40")
    .all() as Record<string, unknown>[];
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
