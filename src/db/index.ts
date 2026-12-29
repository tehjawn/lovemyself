import os from "os";
import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { DEFAULT_MATURITY_MARKERS } from "./seed-markers";

export function getMirrorDataDir(): string {
  const configured = process.env.MIRROR_DATA_DIR;
  if (configured) return path.resolve(configured);
  if (process.env.VERCEL === "1") {
    return path.join(os.tmpdir(), "mirror-data");
  }
  return path.resolve(process.cwd(), "mirror-data");
}

export function getMirrorPaths() {
  const root = getMirrorDataDir();
  return {
    root,
    dbPath: path.join(root, "mirror.db"),
    mediaDir: path.join(root, "media"),
    modelsDir: path.join(root, "models"),
    exportsDir: path.join(root, "exports"),
    tmpDir: path.join(root, "tmp"),
  };
}

export function ensureDataDirectories() {
  const paths = getMirrorPaths();
  for (const dir of [paths.root, paths.mediaDir, paths.modelsDir, paths.exportsDir, paths.tmpDir]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
  }
  return paths;
}

const INIT_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA temp_store = MEMORY;
PRAGMA cache_size = -16000;
PRAGMA busy_timeout = 5000;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS maturity_markers (
  id INTEGER PRIMARY KEY,
  number INTEGER NOT NULL UNIQUE,
  sign TEXT NOT NULL,
  status TEXT NOT NULL,
  takeaway TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Self-Awareness',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS marker_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  marker_id INTEGER NOT NULL REFERENCES maturity_markers(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS check_ins (
  id TEXT PRIMARY KEY,
  entry_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  anxiety_score INTEGER NOT NULL,
  mood_score INTEGER NOT NULL DEFAULT 6,
  tension_map_json TEXT NOT NULL DEFAULT '[]',
  trigger_text TEXT NOT NULL DEFAULT '',
  underlying_fear TEXT NOT NULL DEFAULT '',
  restraint_win TEXT NOT NULL DEFAULT '',
  journal_text TEXT NOT NULL DEFAULT '',
  context_tags_json TEXT NOT NULL DEFAULT '[]',
  linked_marker_ids_json TEXT NOT NULL DEFAULT '[]',
  media_path TEXT,
  media_type TEXT,
  media_duration_sec REAL,
  transcript TEXT,
  transcript_source TEXT,
  prosody_json TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_check_ins_entry_date ON check_ins(entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_check_ins_date_created ON check_ins(entry_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS linguistic_analyses (
  id TEXT PRIMARY KEY,
  check_in_id TEXT NOT NULL REFERENCES check_ins(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  engine TEXT NOT NULL,
  defensiveness INTEGER NOT NULL,
  hedging INTEGER NOT NULL,
  over_explaining INTEGER NOT NULL,
  blame_shifting INTEGER NOT NULL,
  restraint INTEGER NOT NULL,
  emotional_maturity_signal INTEGER NOT NULL,
  evidence_json TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL DEFAULT '',
  suggested_markers_json TEXT NOT NULL DEFAULT '[]',
  raw_response TEXT
);

CREATE INDEX IF NOT EXISTS idx_linguistic_check_in ON linguistic_analyses(check_in_id);
CREATE INDEX IF NOT EXISTS idx_linguistic_check_in_created ON linguistic_analyses(check_in_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marker_history_marker_recorded ON marker_history(marker_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_marker_history_recorded ON marker_history(recorded_at DESC);

CREATE TABLE IF NOT EXISTS biometrics (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL DEFAULT 'oura_csv',
  sleep_score INTEGER,
  readiness_score INTEGER,
  activity_score INTEGER,
  hrv_ms REAL,
  resting_hr REAL,
  sleep_duration_hours REAL,
  deep_sleep_minutes INTEGER,
  rem_sleep_minutes INTEGER,
  temp_deviation_c REAL,
  raw_json TEXT,
  imported_at TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_biometrics_date ON biometrics(date DESC);

CREATE TABLE IF NOT EXISTS pattern_reviews (
  id TEXT PRIMARY KEY,
  period_type TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  engine TEXT NOT NULL,
  check_in_count INTEGER NOT NULL DEFAULT 0,
  headline TEXT NOT NULL,
  blind_spots_json TEXT NOT NULL DEFAULT '[]',
  progress_markers_json TEXT NOT NULL DEFAULT '[]',
  skill_reps_json TEXT NOT NULL DEFAULT '[]',
  biometric_insight TEXT NOT NULL DEFAULT '',
  markdown_report TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS maturity_assessments (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  overall_score INTEGER NOT NULL,
  dimension_scores_json TEXT NOT NULL,
  answers_json TEXT NOT NULL,
  archetype_name TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_maturity_assessments_created ON maturity_assessments(created_at DESC);

CREATE TABLE IF NOT EXISTS practice_sessions (
  id TEXT PRIMARY KEY,
  scenario_id TEXT NOT NULL,
  scenario_title TEXT NOT NULL,
  dimension TEXT NOT NULL,
  score INTEGER NOT NULL,
  grounded_choices INTEGER NOT NULL,
  total_steps INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_practice_sessions_created ON practice_sessions(created_at DESC);

CREATE TABLE IF NOT EXISTS small_wins (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  sticker TEXT NOT NULL DEFAULT 'daisy',
  win_date TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_small_wins_created ON small_wins(pinned DESC, win_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS epiphanies (
  id TEXT PRIMARY KEY,
  insight TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  theme TEXT NOT NULL DEFAULT 'perspective',
  source_author TEXT,
  source_library_id TEXT,
  entry_date TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_epiphanies_order ON epiphanies(pinned DESC, entry_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS soft_spots (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  emblem TEXT NOT NULL DEFAULT 'pebble',
  stage TEXT NOT NULL DEFAULT 'tender',
  gentle_anchor TEXT NOT NULL DEFAULT '',
  protecting TEXT NOT NULL DEFAULT '',
  body_cues_json TEXT NOT NULL DEFAULT '[]',
  old_reflexes_json TEXT NOT NULL DEFAULT '[]',
  dimension TEXT,
  visited_count INTEGER NOT NULL DEFAULT 0,
  handled_count INTEGER NOT NULL DEFAULT 0,
  last_visited_at TEXT,
  last_handled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_soft_spots_updated ON soft_spots(updated_at DESC);

CREATE TABLE IF NOT EXISTS custom_scenarios (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  dimension TEXT NOT NULL,
  dimension_label TEXT NOT NULL,
  hook TEXT NOT NULL,
  prompt_context TEXT NOT NULL DEFAULT '',
  nodes_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_custom_scenarios_created ON custom_scenarios(created_at DESC);

CREATE TABLE IF NOT EXISTS talk_sessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'reflect',
  include_context INTEGER NOT NULL DEFAULT 1,
  icon TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_talk_sessions_updated ON talk_sessions(updated_at DESC);

CREATE TABLE IF NOT EXISTS talk_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES talk_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_talk_messages_session ON talk_messages(session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_pattern_reviews_created ON pattern_reviews(created_at DESC);

CREATE TABLE IF NOT EXISTS care_connections (
  id TEXT PRIMARY KEY,
  group_type TEXT NOT NULL DEFAULT 'care_team',
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  cadence TEXT NOT NULL DEFAULT '',
  contact_note TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  next_session_notes TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  last_reached_out_at TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_care_connections_group ON care_connections(group_type, pinned DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS resource_bookmarks (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'article',
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'saved',
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resource_bookmarks_order ON resource_bookmarks(pinned DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS yearbook_entries (
  year INTEGER PRIMARY KEY,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

declare global {
  // eslint-disable-next-line no-var
  var __mirrorSqlite: Database.Database | undefined;
}

function initializeDatabase(sqlite: Database.Database) {
  // Optional SQLCipher support when linked against SQLCipher and MIRROR_DB_KEY is set
  const dbKey = process.env.MIRROR_DB_KEY;
  if (dbKey) {
    try {
      sqlite.pragma(`key = '${dbKey.replace(/'/g, "''")}'`);
    } catch {
      // Standard SQLite ignores unknown pragma; safe fallback
    }
  }

  sqlite.exec(INIT_SQL);

  // Safe additive migration for feeling_words_json on existing databases
  try {
    const cols = sqlite
      .prepare("PRAGMA table_info(check_ins)")
      .all() as { name: string }[];
    if (!cols.some((c) => c.name === "feeling_words_json")) {
      sqlite.exec(
        "ALTER TABLE check_ins ADD COLUMN feeling_words_json TEXT NOT NULL DEFAULT '[]'"
      );
    }
  } catch {
    // non-fatal
  }

  // Safe additive migration for care_connections.tags_json
  try {
    const cols = sqlite
      .prepare("PRAGMA table_info(care_connections)")
      .all() as { name: string }[];
    if (!cols.some((c) => c.name === "tags_json")) {
      sqlite.exec(
        "ALTER TABLE care_connections ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]'"
      );
    }
  } catch {
    // non-fatal
  }

  // Safe additive migrations for talk_sessions.icon and talk_sessions.archived
  try {
    const cols = sqlite
      .prepare("PRAGMA table_info(talk_sessions)")
      .all() as { name: string }[];
    if (!cols.some((c) => c.name === "icon")) {
      sqlite.exec(
        "ALTER TABLE talk_sessions ADD COLUMN icon TEXT NOT NULL DEFAULT ''"
      );
    }
    if (!cols.some((c) => c.name === "archived")) {
      sqlite.exec(
        "ALTER TABLE talk_sessions ADD COLUMN archived INTEGER NOT NULL DEFAULT 0"
      );
    }
  } catch {
    // non-fatal
  }

  // Safe additive migration for soft_spots.sort_order so user drag-drop priority persists
  try {
    const cols = sqlite
      .prepare("PRAGMA table_info(soft_spots)")
      .all() as { name: string }[];
    if (!cols.some((c) => c.name === "sort_order")) {
      sqlite.exec(
        "ALTER TABLE soft_spots ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0"
      );
      const existing = sqlite
        .prepare("SELECT id FROM soft_spots ORDER BY updated_at DESC, created_at DESC")
        .all() as { id: string }[];
      const setOrder = sqlite.prepare("UPDATE soft_spots SET sort_order = ? WHERE id = ?");
      const tx = sqlite.transaction(() => {
        existing.forEach((row, idx) => setOrder.run(idx, row.id));
      });
      tx();
    }
    if (!cols.some((c) => c.name === "archived")) {
      sqlite.exec("ALTER TABLE soft_spots ADD COLUMN archived INTEGER NOT NULL DEFAULT 0");
    }
    sqlite.exec(
      "CREATE INDEX IF NOT EXISTS idx_soft_spots_sort_order ON soft_spots(sort_order ASC, updated_at DESC)"
    );
  } catch {
    // non-fatal
  }

  // Safe additive migration for epiphanies tending + archive columns
  try {
    const eCols = sqlite
      .prepare("PRAGMA table_info(epiphanies)")
      .all() as { name: string }[];
    if (!eCols.some((c) => c.name === "tended_count")) {
      sqlite.exec("ALTER TABLE epiphanies ADD COLUMN tended_count INTEGER NOT NULL DEFAULT 0");
    }
    if (!eCols.some((c) => c.name === "last_tended_at")) {
      sqlite.exec("ALTER TABLE epiphanies ADD COLUMN last_tended_at TEXT");
    }
    if (!eCols.some((c) => c.name === "archived")) {
      sqlite.exec("ALTER TABLE epiphanies ADD COLUMN archived INTEGER NOT NULL DEFAULT 0");
    }
  } catch {
    // non-fatal
  }

  // Seed default 20 Emotional Maturity Markers on fresh database
  const markerCount = sqlite
    .prepare("SELECT COUNT(*) as count FROM maturity_markers")
    .get() as { count: number };

  const now = new Date().toISOString();
  if (markerCount.count === 0) {
    const insertMarker = sqlite.prepare(`
      INSERT INTO maturity_markers (id, number, sign, status, takeaway, notes, category, updated_at)
      VALUES (?, ?, ?, ?, ?, '', ?, ?)
    `);
    const tx = sqlite.transaction(() => {
      for (const m of DEFAULT_MATURITY_MARKERS) {
        insertMarker.run(m.id, m.number, m.sign, m.status, m.takeaway, m.category, now);
      }
    });
    tx();
  }

  // Seed default local settings
  const defaultSettings: Record<string, string> = {
    ollamaBaseUrl: process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434",
    ollamaModel: process.env.OLLAMA_MODEL || "qwen2.5:14b",
    whisperBinPath: process.env.WHISPER_CPP_BIN || "/opt/homebrew/bin/whisper-cli",
    whisperModelPath:
      process.env.WHISPER_MODEL_PATH ||
      path.join(getMirrorPaths().modelsDir, "ggml-small.en.bin"),
    sfxEnabled: "true",
    encryptionHint: "macOS FileVault / APFS Encrypted Volume Recommended",
  };

  const upsertSetting = sqlite.prepare(`
    INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
  `);
  for (const [key, value] of Object.entries(defaultSettings)) {
    upsertSetting.run(key, value, now);
  }

  // Mark fresh installs as initialized without polluting with fake demo entries
  const bootstrapped = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'demo_bootstrapped'")
    .get() as { value: string } | undefined;

  if (!bootstrapped) {
    sqlite
      .prepare(
        "INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('demo_bootstrapped', '1', ?)"
      )
      .run(now);
  }
}

export function getSqlite(): Database.Database {
  if (globalThis.__mirrorSqlite && globalThis.__mirrorSqlite.open) {
    return globalThis.__mirrorSqlite;
  }

  const { dbPath } = ensureDataDirectories();
  const sqlite = new Database(dbPath);
  try {
    fs.chmodSync(dbPath, 0o600);
  } catch {
    // non-fatal on filesystems without POSIX mode bits
  }
  initializeDatabase(sqlite);
  globalThis.__mirrorSqlite = sqlite;
  return sqlite;
}

export function getDb() {
  return drizzle(getSqlite(), { schema });
}

export function resetDbConnection() {
  if (globalThis.__mirrorSqlite) {
    try {
      globalThis.__mirrorSqlite.close();
    } catch {
      // ignore
    }
    globalThis.__mirrorSqlite = undefined;
  }
}
