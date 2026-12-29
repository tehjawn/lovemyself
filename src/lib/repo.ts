import fs from "fs";
import path from "path";
import { getSqlite, getMirrorPaths } from "@/db";
import type {
  BiometricRecord,
  BodyTensionPoint,
  CheckInRecord,
  LinguisticAnalysis,
  MarkerHistoryEntry,
  MarkerStatus,
  MaturityMarker,
  PatternReviewRecord,
  ProsodyMetrics,
} from "@/types/mirror";

function safeParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function listMarkers(): MaturityMarker[] {
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare("SELECT * FROM maturity_markers ORDER BY number ASC")
    .all() as {
    id: number;
    number: number;
    sign: string;
    status: MarkerStatus;
    takeaway: string;
    notes: string;
    category: string;
    updated_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    sign: r.sign,
    status: r.status,
    takeaway: r.takeaway,
    notes: r.notes,
    category: r.category,
    updatedAt: r.updated_at,
  }));
}

export function listMarkerHistory(markerId?: number): MarkerHistoryEntry[] {
  const sqlite = getSqlite();
  const rows = (
    markerId
      ? sqlite
          .prepare(
            "SELECT * FROM marker_history WHERE marker_id = ? ORDER BY recorded_at DESC"
          )
          .all(markerId)
      : sqlite
          .prepare("SELECT * FROM marker_history ORDER BY recorded_at DESC LIMIT 100")
          .all()
  ) as {
    id: number;
    marker_id: number;
    previous_status: MarkerStatus | null;
    new_status: MarkerStatus;
    note: string;
    recorded_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    markerId: r.marker_id,
    previousStatus: r.previous_status,
    newStatus: r.new_status,
    note: r.note,
    recordedAt: r.recorded_at,
  }));
}

export function listCheckIns(options?: {
  limit?: number;
  startDate?: string;
  endDate?: string;
}): CheckInRecord[] {
  const sqlite = getSqlite();
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (options?.startDate) {
    clauses.push("entry_date >= ?");
    params.push(options.startDate);
  }
  if (options?.endDate) {
    clauses.push("entry_date <= ?");
    params.push(options.endDate);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  let limitSql = "";
  if (options?.limit !== undefined) {
    const safeLimit = Number.isFinite(Number(options.limit))
      ? Math.max(1, Math.min(500, Math.floor(Number(options.limit))))
      : 60;
    limitSql = "LIMIT ?";
    params.push(safeLimit);
  }

  const rows = sqlite
    .prepare(`SELECT * FROM check_ins ${where} ORDER BY entry_date DESC, created_at DESC ${limitSql}`)
    .all(...params) as Record<string, unknown>[];

  if (rows.length === 0) return [];

  const ids = rows.map((r) => String(r.id));
  const placeholders = ids.map(() => "?").join(", ");
  const analysisRows = sqlite
    .prepare(
      `SELECT * FROM linguistic_analyses WHERE check_in_id IN (${placeholders}) ORDER BY created_at DESC`
    )
    .all(...ids) as Record<string, unknown>[];

  const latestAnalysisByCheckIn = new Map<string, LinguisticAnalysis>();
  for (const a of analysisRows) {
    const cid = String(a.check_in_id);
    if (!latestAnalysisByCheckIn.has(cid)) {
      latestAnalysisByCheckIn.set(cid, {
        id: String(a.id),
        checkInId: cid,
        createdAt: String(a.created_at),
        engine: String(a.engine),
        defensiveness: Number(a.defensiveness),
        hedging: Number(a.hedging),
        overExplaining: Number(a.over_explaining),
        blameShifting: Number(a.blame_shifting),
        restraint: Number(a.restraint),
        emotionalMaturitySignal: Number(a.emotional_maturity_signal),
        evidence: safeParse(String(a.evidence_json || "[]"), []),
        summary: String(a.summary || ""),
        suggestedMarkers: safeParse(String(a.suggested_markers_json || "[]"), []),
      });
    }
  }

  return rows.map((r) => mapCheckInRow(r, latestAnalysisByCheckIn.get(String(r.id)) || null));
}

function mapCheckInRow(
  r: Record<string, unknown>,
  analysis: LinguisticAnalysis | null
): CheckInRecord {
  return {
    id: String(r.id),
    entryDate: String(r.entry_date),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    anxietyScore: Number(r.anxiety_score),
    moodScore: Number(r.mood_score),
    tensionMap: safeParse<BodyTensionPoint[]>(String(r.tension_map_json || "[]"), []),
    triggerText: String(r.trigger_text || ""),
    underlyingFear: String(r.underlying_fear || ""),
    restraintWin: String(r.restraint_win || ""),
    journalText: String(r.journal_text || ""),
    contextTags: safeParse<string[]>(String(r.context_tags_json || "[]"), []),
    feelingWords: safeParse<string[]>(String(r.feeling_words_json || "[]"), []),
    linkedMarkerIds: safeParse<number[]>(String(r.linked_marker_ids_json || "[]"), []),
    mediaPath: r.media_path ? String(r.media_path) : null,
    mediaType: (r.media_type as "audio" | "video" | null) || null,
    mediaDurationSec: r.media_duration_sec != null ? Number(r.media_duration_sec) : null,
    transcript: r.transcript ? String(r.transcript) : null,
    transcriptSource:
      (r.transcript_source as "whisper.cpp" | "manual" | "none" | null) || null,
    prosody: safeParse<ProsodyMetrics | null>(
      r.prosody_json ? String(r.prosody_json) : null,
      null
    ),
    isDemo: Number(r.is_demo) === 1,
    analysis,
  };
}

export function getCheckInById(id: string): CheckInRecord | null {
  const sqlite = getSqlite();
  const row = sqlite
    .prepare("SELECT * FROM check_ins WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;

  const a = sqlite
    .prepare("SELECT * FROM linguistic_analyses WHERE check_in_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(id) as Record<string, unknown> | undefined;

  const analysis: LinguisticAnalysis | null = a
    ? {
        id: String(a.id),
        checkInId: id,
        createdAt: String(a.created_at),
        engine: String(a.engine),
        defensiveness: Number(a.defensiveness),
        hedging: Number(a.hedging),
        overExplaining: Number(a.over_explaining),
        blameShifting: Number(a.blame_shifting),
        restraint: Number(a.restraint),
        emotionalMaturitySignal: Number(a.emotional_maturity_signal),
        evidence: safeParse(String(a.evidence_json || "[]"), []),
        summary: String(a.summary || ""),
        suggestedMarkers: safeParse(String(a.suggested_markers_json || "[]"), []),
      }
    : null;

  return mapCheckInRow(row, analysis);
}

export function listBiometrics(limit = 90): BiometricRecord[] {
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare("SELECT * FROM biometrics ORDER BY date DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    source: String(r.source),
    sleepScore: r.sleep_score != null ? Number(r.sleep_score) : null,
    readinessScore: r.readiness_score != null ? Number(r.readiness_score) : null,
    activityScore: r.activity_score != null ? Number(r.activity_score) : null,
    hrvMs: r.hrv_ms != null ? Number(r.hrv_ms) : null,
    restingHr: r.resting_hr != null ? Number(r.resting_hr) : null,
    sleepDurationHours:
      r.sleep_duration_hours != null ? Number(r.sleep_duration_hours) : null,
    deepSleepMinutes:
      r.deep_sleep_minutes != null ? Number(r.deep_sleep_minutes) : null,
    remSleepMinutes: r.rem_sleep_minutes != null ? Number(r.rem_sleep_minutes) : null,
    tempDeviationC: r.temp_deviation_c != null ? Number(r.temp_deviation_c) : null,
    importedAt: String(r.imported_at),
    isDemo: Number(r.is_demo) === 1,
  }));
}

export function listPatternReviews(): PatternReviewRecord[] {
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare("SELECT * FROM pattern_reviews ORDER BY created_at DESC LIMIT 30")
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    periodType: r.period_type as "weekly" | "monthly" | "custom",
    startDate: String(r.start_date),
    endDate: String(r.end_date),
    createdAt: String(r.created_at),
    engine: String(r.engine),
    checkInCount: Number(r.check_in_count),
    headline: String(r.headline),
    blindSpots: safeParse(String(r.blind_spots_json || "[]"), []),
    progressMarkers: safeParse(String(r.progress_markers_json || "[]"), []),
    skillReps: safeParse(String(r.skill_reps_json || "[]"), []),
    biometricInsight: String(r.biometric_insight || ""),
    markdownReport: String(r.markdown_report || ""),
    isDemo: Number(r.is_demo) === 1,
  }));
}

export function computeMarkerIndex(markers: MaturityMarker[]): number {
  const weights: Record<MarkerStatus, number> = {
    strong: 100,
    building: 66,
    focus: 34,
    therapy: 25,
  };
  if (!markers.length) return 0;
  const total = markers.reduce((sum, m) => sum + weights[m.status], 0);
  return Math.round(total / markers.length);
}

function listCheckInsForAnalytics(limit = 180) {
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare(
      `SELECT id, entry_date, anxiety_score, mood_score, tension_map_json, context_tags_json, feeling_words_json, linked_marker_ids_json, prosody_json
       FROM check_ins
       ORDER BY entry_date DESC, created_at DESC
       LIMIT ?`
    )
    .all(limit) as Record<string, unknown>[];

  if (rows.length === 0) return [];

  const ids = rows.map((r) => String(r.id));
  const placeholders = ids.map(() => "?").join(", ");
  const analysisRows = sqlite
    .prepare(
      `SELECT check_in_id, defensiveness, hedging, over_explaining, blame_shifting, restraint, emotional_maturity_signal
       FROM linguistic_analyses
       WHERE check_in_id IN (${placeholders})
       ORDER BY created_at DESC`
    )
    .all(...ids) as Record<string, unknown>[];

  const latestAnalysisByCheckIn = new Map<
    string,
    {
      defensiveness: number;
      hedging: number;
      overExplaining: number;
      blameShifting: number;
      restraint: number;
      emotionalMaturitySignal: number;
    }
  >();
  for (const a of analysisRows) {
    const cid = String(a.check_in_id);
    if (!latestAnalysisByCheckIn.has(cid)) {
      latestAnalysisByCheckIn.set(cid, {
        defensiveness: Number(a.defensiveness),
        hedging: Number(a.hedging),
        overExplaining: Number(a.over_explaining),
        blameShifting: Number(a.blame_shifting),
        restraint: Number(a.restraint),
        emotionalMaturitySignal: Number(a.emotional_maturity_signal),
      });
    }
  }

  return rows.reverse().map((r) => ({
    id: String(r.id),
    entryDate: String(r.entry_date),
    anxietyScore: Number(r.anxiety_score),
    moodScore: Number(r.mood_score),
    tensionMap: safeParse<BodyTensionPoint[]>(String(r.tension_map_json || "[]"), []),
    contextTags: safeParse<string[]>(String(r.context_tags_json || "[]"), []),
    feelingWords: safeParse<string[]>(String(r.feeling_words_json || "[]"), []),
    linkedMarkerIds: safeParse<number[]>(String(r.linked_marker_ids_json || "[]"), []),
    prosody: safeParse<ProsodyMetrics | null>(
      r.prosody_json ? String(r.prosody_json) : null,
      null
    ),
    analysis: latestAnalysisByCheckIn.get(String(r.id)) || null,
  }));
}

export function computeAnalytics() {
  const checkIns = listCheckInsForAnalytics(180); // chronological, narrow projection
  const biometrics = listBiometrics(180);
  const markers = listMarkers();
  const bioByDate = new Map(biometrics.map((b) => [b.date, b]));

  const timeline = checkIns.map((c) => {
    const b = bioByDate.get(c.entryDate);
    const a = c.analysis;
    const reactivity = a
      ? Math.round((a.defensiveness + a.hedging + a.overExplaining + a.blameShifting) / 4)
      : c.anxietyScore * 9;

    return {
      date: c.entryDate,
      label: c.entryDate.slice(5), // MM-DD
      anxiety: c.anxietyScore,
      mood: c.moodScore,
      restraint: a?.restraint ?? 60,
      defensiveness: a?.defensiveness ?? 30,
      hedging: a?.hedging ?? 30,
      overExplaining: a?.overExplaining ?? 30,
      blameShifting: a?.blameShifting ?? 20,
      maturitySignal: a?.emotionalMaturitySignal ?? 65,
      reactivity,
      sleepScore: b?.sleepScore ?? null,
      readinessScore: b?.readinessScore ?? null,
      hrvMs: b?.hrvMs ?? null,
      sleepHours: b?.sleepDurationHours ?? null,
      stressCorrelate: c.prosody?.stressCorrelateScore ?? null,
    };
  });

  // Sleep & HRV vs Reactivity correlation points
  const sleepCorrelation = timeline
    .filter((t) => t.sleepScore !== null)
    .map((t) => ({
      date: t.label,
      sleepScore: t.sleepScore!,
      hrvMs: t.hrvMs ?? 45,
      anxiety: t.anxiety,
      reactivity: t.reactivity,
      restraint: t.restraint,
    }));

  // Single-pass aggregation across check-ins: somatic tension, context tags, feeling words, and linked markers
  const tensionAccumulator = new Map<
    string,
    { region: string; count: number; totalIntensity: number; anxietySum: number }
  >();
  const tagAccumulator = new Map<
    string,
    {
      tag: string;
      count: number;
      anxietySum: number;
      restraintSum: number;
      defensivenessSum: number;
    }
  >();
  const feelingCountsMap = new Map<string, number>();
  const markerTouchCounts = new Map<number, number>();

  for (const c of checkIns) {
    const restraint = c.analysis?.restraint ?? 65;
    const defensiveness = c.analysis?.defensiveness ?? 30;

    for (const pt of c.tensionMap) {
      const curr = tensionAccumulator.get(pt.region);
      if (curr) {
        curr.count += 1;
        curr.totalIntensity += pt.intensity;
        curr.anxietySum += c.anxietyScore;
      } else {
        tensionAccumulator.set(pt.region, {
          region: pt.region,
          count: 1,
          totalIntensity: pt.intensity,
          anxietySum: c.anxietyScore,
        });
      }
    }

    for (const tag of c.contextTags) {
      const curr = tagAccumulator.get(tag);
      if (curr) {
        curr.count += 1;
        curr.anxietySum += c.anxietyScore;
        curr.restraintSum += restraint;
        curr.defensivenessSum += defensiveness;
      } else {
        tagAccumulator.set(tag, {
          tag,
          count: 1,
          anxietySum: c.anxietyScore,
          restraintSum: restraint,
          defensivenessSum: defensiveness,
        });
      }
    }

    for (const w of c.feelingWords || []) {
      const clean = w.trim();
      if (!clean) continue;
      feelingCountsMap.set(clean, (feelingCountsMap.get(clean) || 0) + 1);
    }

    for (const id of c.linkedMarkerIds) {
      markerTouchCounts.set(id, (markerTouchCounts.get(id) || 0) + 1);
    }
  }

  const tensionHeatmap = [...tensionAccumulator.values()]
    .map((t) => ({
      region: t.region,
      count: t.count,
      totalIntensity: t.totalIntensity,
      avgAnxiety: Number((t.anxietySum / t.count).toFixed(1)),
      anxietySum: t.anxietySum,
    }))
    .sort((a, b) => b.totalIntensity - a.totalIntensity);

  const tagHeatmap = [...tagAccumulator.values()]
    .map((t) => ({
      tag: t.tag,
      label: t.tag.replace(/_/g, " "),
      count: t.count,
      avgAnxiety: Number((t.anxietySum / t.count).toFixed(1)),
      avgRestraint: Math.round(t.restraintSum / t.count),
      avgDefensiveness: Math.round(t.defensivenessSum / t.count),
    }))
    .sort((a, b) => b.avgAnxiety - a.avgAnxiety);

  const feelingWordCounts = [...feelingCountsMap.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const markerDistribution = {
    strong: 0,
    building: 0,
    focus: 0,
    therapy: 0,
  };
  for (const m of markers) {
    markerDistribution[m.status] += 1;
  }

  const mostPracticedMarkers = markers
    .map((m) => ({
      id: m.id,
      number: m.number,
      sign: m.sign,
      status: m.status,
      touches: markerTouchCounts.get(m.id) || 0,
    }))
    .filter((m) => m.touches > 0)
    .sort((a, b) => b.touches - a.touches)
    .slice(0, 6);

  // Assessment history timeline (longitudinal quiz scores over time)
  const sqlite = getSqlite();
  const assessmentRows = sqlite
    .prepare(
      "SELECT id, created_at, overall_score, archetype_name, dimension_scores_json FROM maturity_assessments ORDER BY created_at ASC LIMIT 50"
    )
    .all() as Record<string, unknown>[];

  const assessmentTimeline = assessmentRows.map((r, idx) => {
    const dims = safeParse<Record<string, number>>(
      String(r.dimension_scores_json || "{}"),
      {}
    );
    return {
      id: String(r.id),
      date: String(r.created_at).slice(0, 10),
      label: `#${idx + 1} · ${String(r.created_at).slice(5, 10)}`,
      overallScore: Number(r.overall_score),
      archetypeName: String(r.archetype_name || ""),
      ownership: dims.ownership ?? 0,
      autonomy: dims.autonomy ?? 0,
      deescalation: dims.deescalation ?? 0,
      non_reactive: dims.non_reactive ?? 0,
      direct_expression: dims.direct_expression ?? 0,
      repair: dims.repair ?? 0,
    };
  });

  // Summary metrics
  const recent = timeline.slice(-7);
  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

  return {
    summary: {
      totalCheckIns: checkIns.length,
      markerMaturityIndex: computeMarkerIndex(markers),
      recentMaturitySignal: avg(recent.map((r) => r.maturitySignal)),
      recentRestraint: avg(recent.map((r) => r.restraint)),
      recentAnxiety: recent.length
        ? Number((recent.reduce((s, r) => s + r.anxiety, 0) / recent.length).toFixed(1))
        : 0,
      avgSleepScore: avg(
        biometrics.slice(0, 7).map((b) => b.sleepScore ?? 0).filter(Boolean)
      ),
      avgHrvMs: avg(biometrics.slice(0, 7).map((b) => b.hrvMs ?? 0).filter(Boolean)),
    },
    markerDistribution,
    timeline,
    assessmentTimeline,
    sleepCorrelation,
    tensionHeatmap,
    tagHeatmap,
    feelingWordCounts,
    mostPracticedMarkers,
  };
}

export function getStorageStats() {
  const paths = getMirrorPaths();
  let dbBytes = 0;
  try {
    dbBytes = fs.statSync(paths.dbPath).size;
  } catch {
    dbBytes = 0;
  }

  let mediaFiles = 0;
  let mediaBytes = 0;
  try {
    const entries = fs.readdirSync(paths.mediaDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      mediaFiles++;
      try {
        mediaBytes += fs.statSync(path.join(paths.mediaDir, entry.name)).size;
      } catch {
        // ignore transient file removal
      }
    }
  } catch {
    // mediaDir not yet created
  }

  const sqlite = getSqlite();
  const counts = sqlite
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM check_ins WHERE is_demo = 1) as demoCount,
        (SELECT COUNT(*) FROM check_ins) as totalCheckIns,
        (SELECT COUNT(*) FROM biometrics) as totalBiometrics`
    )
    .get() as {
    demoCount: number;
    totalCheckIns: number;
    totalBiometrics: number;
  };

  return {
    dataDir: paths.root,
    dbPath: paths.dbPath,
    mediaDir: paths.mediaDir,
    modelsDir: paths.modelsDir,
    exportsDir: paths.exportsDir,
    dbBytes,
    mediaFiles,
    mediaBytes,
    demoCount: counts.demoCount,
    totalCheckIns: counts.totalCheckIns,
    totalBiometrics: counts.totalBiometrics,
  };
}
