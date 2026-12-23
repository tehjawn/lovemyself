import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const maturityMarkers = sqliteTable("maturity_markers", {
  id: integer("id").primaryKey(),
  number: integer("number").notNull().unique(),
  sign: text("sign").notNull(),
  status: text("status").notNull(), // 'strong' | 'building' | 'focus' | 'therapy'
  takeaway: text("takeaway").notNull(),
  notes: text("notes").notNull().default(""),
  category: text("category").notNull().default("Self-Awareness"),
  updatedAt: text("updated_at").notNull(),
});

export const markerHistory = sqliteTable("marker_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  markerId: integer("marker_id")
    .notNull()
    .references(() => maturityMarkers.id, { onDelete: "cascade" }),
  previousStatus: text("previous_status"),
  newStatus: text("new_status").notNull(),
  note: text("note").notNull().default(""),
  recordedAt: text("recorded_at").notNull(),
});

export const checkIns = sqliteTable("check_ins", {
  id: text("id").primaryKey(),
  entryDate: text("entry_date").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  anxietyScore: integer("anxiety_score").notNull(),
  moodScore: integer("mood_score").notNull().default(6),
  tensionMapJson: text("tension_map_json").notNull().default("[]"),
  triggerText: text("trigger_text").notNull().default(""),
  underlyingFear: text("underlying_fear").notNull().default(""),
  restraintWin: text("restraint_win").notNull().default(""),
  journalText: text("journal_text").notNull().default(""),
  contextTagsJson: text("context_tags_json").notNull().default("[]"),
  linkedMarkerIdsJson: text("linked_marker_ids_json").notNull().default("[]"),
  mediaPath: text("media_path"),
  mediaType: text("media_type"),
  mediaDurationSec: real("media_duration_sec"),
  transcript: text("transcript"),
  transcriptSource: text("transcript_source"),
  prosodyJson: text("prosody_json"),
  isDemo: integer("is_demo").notNull().default(0),
});

export const linguisticAnalyses = sqliteTable("linguistic_analyses", {
  id: text("id").primaryKey(),
  checkInId: text("check_in_id")
    .notNull()
    .references(() => checkIns.id, { onDelete: "cascade" }),
  createdAt: text("created_at").notNull(),
  engine: text("engine").notNull(),
  defensiveness: integer("defensiveness").notNull(),
  hedging: integer("hedging").notNull(),
  overExplaining: integer("over_explaining").notNull(),
  blameShifting: integer("blame_shifting").notNull(),
  restraint: integer("restraint").notNull(),
  emotionalMaturitySignal: integer("emotional_maturity_signal").notNull(),
  evidenceJson: text("evidence_json").notNull().default("[]"),
  summary: text("summary").notNull().default(""),
  suggestedMarkersJson: text("suggested_markers_json").notNull().default("[]"),
  rawResponse: text("raw_response"),
});

export const biometrics = sqliteTable("biometrics", {
  id: text("id").primaryKey(),
  date: text("date").notNull().unique(),
  source: text("source").notNull().default("oura_csv"),
  sleepScore: integer("sleep_score"),
  readinessScore: integer("readiness_score"),
  activityScore: integer("activity_score"),
  hrvMs: real("hrv_ms"),
  restingHr: real("resting_hr"),
  sleepDurationHours: real("sleep_duration_hours"),
  deepSleepMinutes: integer("deep_sleep_minutes"),
  remSleepMinutes: integer("rem_sleep_minutes"),
  tempDeviationC: real("temp_deviation_c"),
  rawJson: text("raw_json"),
  importedAt: text("imported_at").notNull(),
  isDemo: integer("is_demo").notNull().default(0),
});

export const patternReviews = sqliteTable("pattern_reviews", {
  id: text("id").primaryKey(),
  periodType: text("period_type").notNull(), // 'weekly' | 'monthly' | 'custom'
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  createdAt: text("created_at").notNull(),
  engine: text("engine").notNull(),
  checkInCount: integer("check_in_count").notNull().default(0),
  headline: text("headline").notNull(),
  blindSpotsJson: text("blind_spots_json").notNull().default("[]"),
  progressMarkersJson: text("progress_markers_json").notNull().default("[]"),
  skillRepsJson: text("skill_reps_json").notNull().default("[]"),
  biometricInsight: text("biometric_insight").notNull().default(""),
  markdownReport: text("markdown_report").notNull().default(""),
  isDemo: integer("is_demo").notNull().default(0),
});

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const maturityAssessments = sqliteTable("maturity_assessments", {
  id: text("id").primaryKey(),
  createdAt: text("created_at").notNull(),
  overallScore: integer("overall_score").notNull(),
  dimensionScoresJson: text("dimension_scores_json").notNull(),
  answersJson: text("answers_json").notNull(),
  archetypeName: text("archetype_name").notNull(),
});

export const practiceSessions = sqliteTable("practice_sessions", {
  id: text("id").primaryKey(),
  scenarioId: text("scenario_id").notNull(),
  scenarioTitle: text("scenario_title").notNull(),
  dimension: text("dimension").notNull(),
  score: integer("score").notNull(),
  groundedChoices: integer("grounded_choices").notNull(),
  totalSteps: integer("total_steps").notNull(),
  createdAt: text("created_at").notNull(),
});
