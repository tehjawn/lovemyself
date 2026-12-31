"use client";

import { DEFAULT_MATURITY_MARKERS } from "@/db/seed-markers";
import { clearDeepArchive } from "@/lib/storageArchive";
import { safeSetLocalStorage } from "@/lib/storageHealth";
import { emitLocalMutation, recordSyncTombstone } from "@/lib/syncEvents";
import {
  parseOuraCsv,
  parseOuraJson,
  SAMPLE_OURA_CSV,
  type ParsedBiometricDay,
} from "@/lib/oura/parser";
import type {
  AssessmentAttempt,
  DimensionId,
  LikertValue,
} from "@/modules/assessment/types";
import type {
  PracticeFeeling,
  PracticeSessionRecord,
} from "@/modules/practice/types";
import type {
  BiometricRecord,
  BodyTensionPoint,
  CareConnectionGroup,
  CareConnectionRecord,
  CheckInRecord,
  EpiphanyRecord,
  EpiphanyThemeId,
  LinguisticAnalysis,
  LinguisticEvidence,
  MarkerHistoryEntry,
  MarkerStatus,
  MaturityMarker,
  PatternReviewRecord,
  ProsodyMetrics,
  ResourceBookmarkKind,
  ResourceBookmarkRecord,
  ResourceBookmarkStatus,
  ReviewBlindSpot,
  ReviewProgressMarker,
  ReviewSkillRep,
  SmallWinRecord,
  SoftSpotEmblemId,
  SoftSpotRecord,
  SoftSpotStage,
} from "@/types/mirror";

const KEYS = {
  assessments: "lovemyself_assessments_v1",
  checkIns: "lovemyself_checkins_v1",
  practice: "lovemyself_practice_v1",
  markers: "lovemyself_markers_v1",
  markerHistory: "lovemyself_marker_history_v1",
  biometrics: "lovemyself_biometrics_v1",
  reviews: "lovemyself_reviews_v1",
  wins: "lovemyself_wins_v1",
  softSpots: "lovemyself_soft_spots_v1",
  epiphanies: "lovemyself_epiphanies_v1",
  epiphanyLibrary: "lovemyself_epiphany_library_v1",
  connections: "lovemyself_connections_v1",
  bookmarks: "lovemyself_bookmarks_v1",
} as const;

import { isWebMode } from "@/lib/runtime";
export { isWebMode };

const parsedJsonCache = new Map<string, { raw: string; parsed: unknown }>();

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      parsedJsonCache.delete(key);
      return fallback;
    }
    const cached = parsedJsonCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.parsed as T;
    }
    const parsed = JSON.parse(raw) as T;
    parsedJsonCache.set(key, { raw, parsed });
    return parsed;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(value);
  parsedJsonCache.set(key, { raw: serialized, parsed: value });
  safeSetLocalStorage(key, serialized);
  emitLocalMutation();
}

function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function extractSentenceWithMatch(text: string, regex: RegExp): string | null {
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sentence of sentences) {
    if (regex.test(sentence)) {
      return sentence.length > 160 ? `${sentence.slice(0, 157)}...` : sentence;
    }
  }
  return null;
}

/** Pure browser-side offline linguistic reflection (zero network calls) */
function analyzeTextInBrowser(input: {
  checkInId: string;
  anxietyScore: number;
  moodScore: number;
  triggerText: string;
  underlyingFear: string;
  restraintWin: string;
  journalText: string;
}): LinguisticAnalysis {
  const corpus = [
    input.triggerText,
    input.underlyingFear,
    input.restraintWin,
    input.journalText,
  ]
    .filter(Boolean)
    .join(" ");

  const lower = corpus.toLowerCase();
  const wordCount = corpus.trim().split(/\s+/).filter(Boolean).length;

  const patterns = {
    defensiveness:
      /\b(technically|to be fair|i had no choice|only because|not my fault|just trying to|defend|justify|excuse|armored|reflex)\b/i,
    hedging:
      /\b(i guess|maybe|kind of|sort of|honestly|probably|just wanted|a little bit|might be wrong|i suppose)\b/i,
    overExplaining:
      /\b(clarify|explain|paragraph|rehears|three different|make sure they|misread|understand my tone|over-explain)\b/i,
    blameShifting:
      /\b(they never|they always|made me|their fault|leaving me hanging|refuse to listen|because they)\b/i,
    restraint:
      /\b(paused|stepped back|waited|breathed|walk|plainly|owned|apologized|thanked|put phone|did not send|didn't send|boundary|calm|sober|rested|grounded)\b/i,
  };

  const countMatches = (re: RegExp) =>
    (corpus.match(new RegExp(re.source, "gi")) || []).length;

  const defHits = countMatches(patterns.defensiveness);
  const hedgeHits = countMatches(patterns.hedging);
  const overHits = countMatches(patterns.overExplaining);
  const blameHits = countMatches(patterns.blameShifting);
  const restHits = countMatches(patterns.restraint);

  const clamp = (n: number) => Math.max(5, Math.min(96, Math.round(n)));

  const defensiveness = clamp(16 + defHits * 18 + (input.anxietyScore >= 7 ? 14 : 0));
  const hedging = clamp(14 + hedgeHits * 16 + (lower.includes("?") ? 6 : 0));
  const overExplaining = clamp(
    15 + overHits * 20 + (wordCount > 110 ? 18 : wordCount > 60 ? 8 : 0)
  );
  const blameShifting = clamp(10 + blameHits * 22);
  const restraint = clamp(
    36 +
      restHits * 14 +
      (input.restraintWin.trim().length > 10 ? 22 : 0) +
      (input.moodScore >= 7 ? 10 : 0) -
      blameHits * 8
  );

  const reactivityAvg = (defensiveness + hedging + overExplaining + blameShifting) / 4;
  const emotionalMaturitySignal = clamp(restraint * 0.62 + (100 - reactivityAvg) * 0.38);

  const evidence: LinguisticEvidence[] = [];
  const addQuote = (
    dimension: LinguisticEvidence["dimension"],
    re: RegExp,
    rationale: string
  ) => {
    const quote = extractSentenceWithMatch(corpus, re);
    if (quote) evidence.push({ dimension, quote, rationale });
  };

  if (restHits > 0 || input.restraintWin.trim()) {
    const q =
      extractSentenceWithMatch(corpus, patterns.restraint) ||
      input.restraintWin.trim().slice(0, 150);
    if (q) {
      evidence.push({
        dimension: "restraint",
        quote: q,
        rationale: "Steady pause, self-awareness, or calm boundary holding.",
      });
    }
  }
  if (overHits > 0) {
    addQuote(
      "over_explaining",
      patterns.overExplaining,
      "Urge to explain extra so the other person understands your intent."
    );
  }
  if (hedgeHits > 0) {
    addQuote(
      "hedging",
      patterns.hedging,
      "Softening qualifiers around a feeling or need."
    );
  }
  if (defHits > 0) {
    addQuote(
      "defensiveness",
      patterns.defensiveness,
      "Protective language bracing against perceived criticism."
    );
  }
  if (blameHits > 0) {
    addQuote(
      "blame_shifting",
      patterns.blameShifting,
      "Framing centered on what someone else did under stress."
    );
  }

  const summary =
    restraint >= 75
      ? "Strong calm and self-regulation - you noticed tension and met it with steadiness."
      : defensiveness >= 50 || overExplaining >= 55
        ? "A bit of protective or explaining energy showed up under stress - two plain, gentle sentences can make things feel lighter."
        : "Thoughtful, grounded reflection with honest awareness of how you're feeling.";

  return {
    id: uid("ana"),
    checkInId: input.checkInId,
    createdAt: new Date().toISOString(),
    engine: "on-device",
    defensiveness,
    hedging,
    overExplaining,
    blameShifting,
    restraint,
    emotionalMaturitySignal,
    evidence: evidence.slice(0, 4),
    summary,
    suggestedMarkers: [],
  };
}

// ---------- Assessments ----------
export function webListAssessments(): AssessmentAttempt[] {
  return readJson<AssessmentAttempt[]>(KEYS.assessments, []);
}

export function webSaveAssessment(input: {
  overallScore: number;
  dimensionScores: Record<DimensionId, number>;
  answers: Record<number, LikertValue>;
  archetypeName: string;
}): { attempt: AssessmentAttempt; attempts: AssessmentAttempt[] } {
  const attempt: AssessmentAttempt = {
    id: uid("assess"),
    createdAt: new Date().toISOString(),
    overallScore: Math.max(0, Math.min(100, Math.round(input.overallScore))),
    dimensionScores: input.dimensionScores,
    answers: input.answers,
    archetypeName: input.archetypeName,
  };
  const updated = [attempt, ...webListAssessments()].slice(0, 50);
  writeJson(KEYS.assessments, updated);
  return { attempt, attempts: updated };
}

// ---------- Check-Ins ----------
export function webListCheckIns(limit = 50): CheckInRecord[] {
  return readJson<CheckInRecord[]>(KEYS.checkIns, []).slice(0, limit);
}

export function webSaveCheckIn(input: {
  entryDate: string;
  anxietyScore: number;
  moodScore: number;
  tensionMap: BodyTensionPoint[];
  triggerText: string;
  underlyingFear: string;
  restraintWin: string;
  journalText: string;
  contextTags: string[];
  feelingWords?: string[];
  linkedMarkerIds: number[];
  prosody?: ProsodyMetrics | null;
  mediaType?: "audio" | "video" | null;
  mediaDurationSec?: number | null;
}): CheckInRecord {
  const now = new Date().toISOString();
  const id = uid("ci");
  const analysis = analyzeTextInBrowser({
    checkInId: id,
    anxietyScore: input.anxietyScore,
    moodScore: input.moodScore,
    triggerText: input.triggerText,
    underlyingFear: input.underlyingFear,
    restraintWin: input.restraintWin,
    journalText: input.journalText,
  });

  const record: CheckInRecord = {
    id,
    entryDate: input.entryDate,
    createdAt: now,
    updatedAt: now,
    anxietyScore: input.anxietyScore,
    moodScore: input.moodScore,
    tensionMap: input.tensionMap || [],
    triggerText: input.triggerText || "",
    underlyingFear: input.underlyingFear || "",
    restraintWin: input.restraintWin || "",
    journalText: input.journalText || "",
    contextTags: input.contextTags || [],
    feelingWords: Array.isArray(input.feelingWords) ? input.feelingWords.slice(0, 6) : [],
    linkedMarkerIds: input.linkedMarkerIds || [],
    mediaPath: null,
    mediaType: input.mediaType ?? null,
    mediaDurationSec: input.mediaDurationSec ?? null,
    transcript: null,
    transcriptSource: "none",
    prosody: input.prosody ?? null,
    isDemo: false,
    analysis,
  };

  const next = [record, ...webListCheckIns(300)].sort((a, b) =>
    b.entryDate.localeCompare(a.entryDate) || b.createdAt.localeCompare(a.createdAt)
  );
  writeJson(KEYS.checkIns, next);
  return record;
}

export function webDeleteCheckIn(id: string) {
  recordSyncTombstone("checkIns", id);
  const next = webListCheckIns(300).filter((c) => c.id !== id);
  writeJson(KEYS.checkIns, next);
}

// ---------- Practice ----------
export function webListPractice(): PracticeSessionRecord[] {
  return readJson<PracticeSessionRecord[]>(KEYS.practice, []);
}

export function webSavePractice(input: {
  scenarioId: string;
  scenarioTitle: string;
  dimension: DimensionId;
  score: number;
  groundedChoices: number;
  totalSteps: number;
}): { session: PracticeSessionRecord; sessions: PracticeSessionRecord[] } {
  const session: PracticeSessionRecord = {
    id: uid("prac"),
    scenarioId: input.scenarioId,
    scenarioTitle: input.scenarioTitle,
    dimension: input.dimension,
    score: input.score,
    groundedChoices: input.groundedChoices,
    totalSteps: input.totalSteps,
    feeling: null,
    createdAt: new Date().toISOString(),
  };
  const updated = [session, ...webListPractice()].slice(0, 100);
  writeJson(KEYS.practice, updated);
  return { session, sessions: updated };
}

export function webSetPracticeFeeling(
  id: string,
  feeling: PracticeFeeling
): PracticeSessionRecord[] {
  const updated = webListPractice().map((s) =>
    s.id === id ? { ...s, feeling } : s
  );
  writeJson(KEYS.practice, updated);
  return updated;
}

// ---------- 20 Markers ----------
export function webListMarkers(): {
  markers: MaturityMarker[];
  history: MarkerHistoryEntry[];
} {
  const stored = readJson<MaturityMarker[] | null>(KEYS.markers, null);
  let markers: MaturityMarker[];
  if (!stored || stored.length === 0) {
    const now = new Date().toISOString();
    markers = DEFAULT_MATURITY_MARKERS.map((m) => ({
      ...m,
      notes: "",
      updatedAt: now,
    }));
    writeJson(KEYS.markers, markers);
  } else {
    markers = stored;
  }
  const history = readJson<MarkerHistoryEntry[]>(KEYS.markerHistory, []);
  return { markers, history };
}

export function webUpdateMarker(input: {
  id: number;
  status?: MarkerStatus;
  takeaway?: string;
  notes?: string;
  historyNote?: string;
}): { markers: MaturityMarker[]; history: MarkerHistoryEntry[] } {
  const { markers, history } = webListMarkers();
  const now = new Date().toISOString();
  let nextHistory = history;

  const nextMarkers = markers.map((m) => {
    if (m.id !== input.id) return m;
    if (input.status && input.status !== m.status) {
      nextHistory = [
        {
          id: Date.now(),
          markerId: m.id,
          previousStatus: m.status,
          newStatus: input.status,
          note: input.historyNote || "Updated marker status",
          recordedAt: now,
        },
        ...history,
      ].slice(0, 100);
    }
    return {
      ...m,
      status: input.status ?? m.status,
      takeaway: input.takeaway ?? m.takeaway,
      notes: input.notes ?? m.notes,
      updatedAt: now,
    };
  });

  writeJson(KEYS.markers, nextMarkers);
  writeJson(KEYS.markerHistory, nextHistory);
  return { markers: nextMarkers, history: nextHistory };
}

// ---------- Biometrics ----------
export function webListBiometrics(): {
  biometrics: BiometricRecord[];
  sampleCsv: string;
} {
  return {
    biometrics: readJson<BiometricRecord[]>(KEYS.biometrics, []),
    sampleCsv: SAMPLE_OURA_CSV,
  };
}

export function webImportBiometrics(input: {
  format: "csv" | "json" | "manual";
  content?: string;
  manual?: {
    date: string;
    sleepScore: number | null;
    readinessScore: number | null;
    hrvMs: number | null;
  };
}): { importedCount: number; biometrics: BiometricRecord[] } {
  let parsed: ParsedBiometricDay[] = [];
  if (input.format === "csv" && input.content) {
    parsed = parseOuraCsv(input.content);
  } else if (input.format === "json" && input.content) {
    parsed = parseOuraJson(input.content);
  } else if (input.format === "manual" && input.manual) {
    parsed = [
      {
        date: input.manual.date,
        source: "manual",
        sleepScore: input.manual.sleepScore,
        readinessScore: input.manual.readinessScore,
        activityScore: null,
        hrvMs: input.manual.hrvMs,
        restingHr: null,
        sleepDurationHours: null,
        deepSleepMinutes: null,
        remSleepMinutes: null,
        tempDeviationC: null,
        rawJson: "{}",
      },
    ];
  }

  const existing = webListBiometrics().biometrics;
  const byDate = new Map(existing.map((b) => [b.date, b]));
  const now = new Date().toISOString();

  for (const p of parsed) {
    byDate.set(p.date, {
      id: byDate.get(p.date)?.id || uid("bio"),
      date: p.date,
      source: p.source,
      sleepScore: p.sleepScore,
      readinessScore: p.readinessScore,
      activityScore: p.activityScore,
      hrvMs: p.hrvMs,
      restingHr: p.restingHr,
      sleepDurationHours: p.sleepDurationHours,
      deepSleepMinutes: p.deepSleepMinutes,
      remSleepMinutes: p.remSleepMinutes,
      tempDeviationC: p.tempDeviationC,
      importedAt: now,
      isDemo: false,
    });
  }

  const biometrics = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
  writeJson(KEYS.biometrics, biometrics);
  return { importedCount: parsed.length, biometrics };
}

// ---------- Pattern Reviews ----------
export function webListReviews(): PatternReviewRecord[] {
  return readJson<PatternReviewRecord[]>(KEYS.reviews, []);
}

export function webGenerateReview(periodType: "weekly" | "monthly"): {
  review: PatternReviewRecord;
  reviews: PatternReviewRecord[];
} {
  const days = periodType === "monthly" ? 30 : 14;
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - days);
  const startDate = start.toISOString().slice(0, 10);
  const endDate = end.toISOString().slice(0, 10);

  const checkIns = webListCheckIns(200).filter(
    (c) => c.entryDate >= startDate && c.entryDate <= endDate
  );
  const biometrics = webListBiometrics().biometrics;
  const count = checkIns.length;

  const avg = (nums: number[]) =>
    nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : 0;

  let headline =
    "A quiet stretch waiting to unfold - capture a few quick check-ins to hear your story emerge.";
  const blindSpots: ReviewBlindSpot[] = [];
  const progressMarkers: ReviewProgressMarker[] = [];
  const skillReps: ReviewSkillRep[] = [];
  let biometricInsight = "";

  if (count > 0) {
    const avgStress = checkIns.reduce((s, c) => s + c.anxietyScore, 0) / count;
    const scored = checkIns.filter((c) => c.analysis);
    const avgRestraint = avg(scored.map((c) => c.analysis!.restraint));
    const avgOverExp = avg(scored.map((c) => c.analysis!.overExplaining));
    const avgDef = avg(scored.map((c) => c.analysis!.defensiveness));
    const avgHedge = avg(scored.map((c) => c.analysis!.hedging));

    // Top feeling words in this stretch
    const feelingCounts = new Map<string, { label: string; count: number }>();
    for (const c of checkIns) {
      for (const w of c.feelingWords || []) {
        const cleaned = w.trim();
        if (!cleaned) continue;
        const k = cleaned.toLowerCase();
        const prev = feelingCounts.get(k);
        if (prev) prev.count += 1;
        else feelingCounts.set(k, { label: cleaned, count: 1 });
      }
    }
    const topWords = [...feelingCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 2)
      .map((x) => x.label.toLowerCase());

    const sortedByStress = [...checkIns].sort((a, b) => b.anxietyScore - a.anxietyScore);
    const peakEntry = sortedByStress[0];
    const calmEntry = sortedByStress[sortedByStress.length - 1];

    if (topWords.length >= 2) {
      headline =
        avgStress <= 4.5
          ? `Mostly ${topWords[0]} and ${topWords[1]} lately - finding a steadier rhythm when it counts.`
          : `You moved through ${topWords[0]} and ${topWords[1]} moments while staying honest with yourself.`;
    } else if (topWords.length === 1) {
      headline =
        avgStress <= 4.5
          ? `A stretch colored by feeling ${topWords[0]}, with real calm underneath.`
          : `Holding ${topWords[0]} moments gently instead of rushing past them.`;
    } else {
      headline =
        avgStress <= 4.5
          ? "A steadier stretch lately - more space between what happens and how you respond."
          : "You carried some heavy weather lately and still paused to check in with yourself.";
    }

    blindSpots.push({
      title:
        avgOverExp >= avgDef && avgOverExp >= avgHedge
          ? "Wanting to explain away the tension"
          : avgHedge >= avgDef
            ? "Softening what you actually need"
            : "Bracing when things feel sharp",
      detail: peakEntry.triggerText
        ? `Things felt tenderest around "${peakEntry.triggerText}". Pausing for a breath and saying one plain, kind sentence can take the pressure off.`
        : "On your heaviest day lately, tension crept in quickly. Slowing down to one or two plain sentences can soften that moment.",
      evidenceQuote: peakEntry.journalText.trim().slice(0, 130) || undefined,
    });

    progressMarkers.push({
      title:
        avgRestraint >= 65
          ? "Pausing before reacting"
          : "Noticing feelings as they arrive",
      detail:
        calmEntry.restraintWin?.trim() ||
        "You took a quiet moment to check in honestly instead of running on autopilot.",
      markerId: 18,
    });

    progressMarkers.push({
      title: "Staying in touch with yourself",
      detail:
        "Coming back to name how you actually feel - whether calm or tender - builds quiet self-trust over time.",
      markerId: 19,
    });

    const bioByDate = new Map(biometrics.map((b) => [b.date, b]));
    const paired = checkIns
      .map((c) => ({ c, b: bioByDate.get(c.entryDate) }))
      .filter((p) => p.b && p.b.sleepScore != null);

    if (paired.length >= 2) {
      const rested = paired.filter((p) => (p.b!.sleepScore ?? 0) >= 75);
      biometricInsight =
        rested.length >= Math.ceil(paired.length / 2)
          ? "Better rest seemed to give your nervous system extra cushion across this stretch."
          : "Lighter sleep showed up right alongside your more stretched days - extra gentleness helps on tired mornings.";
    }
  }

  skillReps.push(
    {
      title: "Two-Sentence Clarity",
      protocol:
        "When you feel the urge to over-explain or go quiet, try sharing what you feel in two plain, kind sentences.",
      targetMarkerId: 2,
    },
    {
      title: "One Breath Before Replying",
      protocol:
        "When tension rises in your jaw or chest, pause for one full exhale before answering or texting back.",
      targetMarkerId: 18,
    }
  );

  const review: PatternReviewRecord = {
    id: uid("rev"),
    periodType,
    startDate,
    endDate,
    createdAt: new Date().toISOString(),
    engine: "on-device",
    checkInCount: count,
    headline,
    blindSpots,
    progressMarkers,
    skillReps,
    biometricInsight,
    markdownReport: `# LoveMyself Pattern Review (${startDate} to ${endDate})\n\n${headline}`,
    isDemo: false,
  };

  const reviews = [review, ...webListReviews()].slice(0, 20);
  writeJson(KEYS.reviews, reviews);
  return { review, reviews };
}

// ---------- Analytics ----------
export function webComputeAnalytics() {
  const checkIns = [...webListCheckIns(180)].reverse();
  const biometrics = webListBiometrics().biometrics;
  const { markers } = webListMarkers();
  const assessments = [...webListAssessments()].reverse();
  const bioByDate = new Map(biometrics.map((b) => [b.date, b]));

  const timeline = checkIns.map((c) => {
    const b = bioByDate.get(c.entryDate);
    const a = c.analysis;
    const reactivity = a
      ? Math.round((a.defensiveness + a.hedging + a.overExplaining + a.blameShifting) / 4)
      : c.anxietyScore * 9;

    return {
      date: c.entryDate,
      label: c.entryDate.slice(5),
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
      hrvMs: b?.hrvMs ?? null,
    };
  });

  const assessmentTimeline = assessments.map((a, idx) => ({
    id: a.id,
    date: a.createdAt.slice(0, 10),
    label: `#${idx + 1} · ${a.createdAt.slice(5, 10)}`,
    overallScore: a.overallScore,
    archetypeName: a.archetypeName,
    ownership: a.dimensionScores.ownership ?? 0,
    autonomy: a.dimensionScores.autonomy ?? 0,
    deescalation: a.dimensionScores.deescalation ?? 0,
    non_reactive: a.dimensionScores.non_reactive ?? 0,
    direct_expression: a.dimensionScores.direct_expression ?? 0,
    repair: a.dimensionScores.repair ?? 0,
  }));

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

  const tensionAcc = new Map<
    string,
    { region: string; count: number; totalIntensity: number; avgAnxiety: number; sum: number }
  >();
  for (const c of checkIns) {
    for (const pt of c.tensionMap) {
      const curr = tensionAcc.get(pt.region) || {
        region: pt.region,
        count: 0,
        totalIntensity: 0,
        avgAnxiety: 0,
        sum: 0,
      };
      curr.count += 1;
      curr.totalIntensity += pt.intensity;
      curr.sum += c.anxietyScore;
      curr.avgAnxiety = Number((curr.sum / curr.count).toFixed(1));
      tensionAcc.set(pt.region, curr);
    }
  }

  const tagAcc = new Map<
    string,
    { tag: string; count: number; anx: number; rest: number; def: number }
  >();
  for (const c of checkIns) {
    for (const tag of c.contextTags) {
      const curr = tagAcc.get(tag) || { tag, count: 0, anx: 0, rest: 0, def: 0 };
      curr.count += 1;
      curr.anx += c.anxietyScore;
      curr.rest += c.analysis?.restraint ?? 65;
      curr.def += c.analysis?.defensiveness ?? 30;
      tagAcc.set(tag, curr);
    }
  }

  const tagHeatmap = [...tagAcc.values()]
    .map((t) => ({
      tag: t.tag,
      label: t.tag.replace(/_/g, " "),
      count: t.count,
      avgAnxiety: Number((t.anx / t.count).toFixed(1)),
      avgRestraint: Math.round(t.rest / t.count),
      avgDefensiveness: Math.round(t.def / t.count),
    }))
    .sort((a, b) => b.avgAnxiety - a.avgAnxiety);

  const feelingCountsMap = new Map<string, number>();
  for (const c of checkIns) {
    for (const w of c.feelingWords || []) {
      const clean = w.trim();
      if (!clean) continue;
      feelingCountsMap.set(clean, (feelingCountsMap.get(clean) || 0) + 1);
    }
  }
  const feelingWordCounts = [...feelingCountsMap.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const weights: Record<MarkerStatus, number> = {
    strong: 100,
    building: 66,
    focus: 34,
    therapy: 25,
  };
  const markerMaturityIndex = markers.length
    ? Math.round(markers.reduce((s, m) => s + weights[m.status], 0) / markers.length)
    : 0;

  const recent = timeline.slice(-7);
  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

  return {
    summary: {
      totalCheckIns: checkIns.length,
      markerMaturityIndex,
      recentMaturitySignal: avg(recent.map((r) => r.maturitySignal)),
      recentRestraint: avg(recent.map((r) => r.restraint)),
      recentAnxiety: recent.length
        ? Number((recent.reduce((s, r) => s + r.anxiety, 0) / recent.length).toFixed(1))
        : 0,
      avgSleepScore: avg(biometrics.slice(0, 7).map((b) => b.sleepScore ?? 0).filter(Boolean)),
      avgHrvMs: avg(biometrics.slice(0, 7).map((b) => b.hrvMs ?? 0).filter(Boolean)),
    },
    timeline,
    assessmentTimeline,
    sleepCorrelation,
    tensionHeatmap: [...tensionAcc.values()].sort(
      (a, b) => b.totalIntensity - a.totalIntensity
    ),
    tagHeatmap,
    feelingWordCounts,
    mostPracticedMarkers: [],
  };
}

// ---------- Small Wins ----------
export function webListWins(): SmallWinRecord[] {
  const list = readJson<SmallWinRecord[]>(KEYS.wins, []);
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.winDate.localeCompare(a.winDate) || b.createdAt.localeCompare(a.createdAt);
  });
}

export function webAddWin(input: {
  title: string;
  note?: string;
  sticker: SmallWinRecord["sticker"];
  winDate?: string;
}): { win: SmallWinRecord; wins: SmallWinRecord[] } {
  const now = new Date().toISOString();
  const win: SmallWinRecord = {
    id: uid("win"),
    title: input.title.trim(),
    note: (input.note || "").trim(),
    sticker: input.sticker || "daisy",
    winDate: input.winDate || now.slice(0, 10),
    pinned: false,
    createdAt: now,
  };
  const updated = [win, ...readJson<SmallWinRecord[]>(KEYS.wins, [])].slice(0, 400);
  writeJson(KEYS.wins, updated);
  return { win, wins: webListWins() };
}

export function webTogglePinWin(id: string): SmallWinRecord[] {
  const updated = readJson<SmallWinRecord[]>(KEYS.wins, []).map((w) =>
    w.id === id ? { ...w, pinned: !w.pinned } : w
  );
  writeJson(KEYS.wins, updated);
  return webListWins();
}

export function webDeleteWin(id: string): SmallWinRecord[] {
  recordSyncTombstone("wins", id);
  const updated = readJson<SmallWinRecord[]>(KEYS.wins, []).filter((w) => w.id !== id);
  writeJson(KEYS.wins, updated);
  return webListWins();
}

// ---------- Epiphanies ----------
export function webListEpiphanies(): EpiphanyRecord[] {
  const list = readJson<EpiphanyRecord[]>(KEYS.epiphanies, []);
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.entryDate.localeCompare(a.entryDate) || b.createdAt.localeCompare(a.createdAt);
  });
}

export function webAddEpiphany(input: {
  insight: string;
  context?: string;
  theme?: EpiphanyThemeId;
  sourceAuthor?: string | null;
  sourceLibraryId?: string | null;
  entryDate?: string;
  pinned?: boolean;
  tendedCount?: number;
  lastTendedAt?: string | null;
}): { epiphany: EpiphanyRecord; epiphanies: EpiphanyRecord[] } {
  const existing = readJson<EpiphanyRecord[]>(KEYS.epiphanies, []);
  if (input.sourceLibraryId) {
    const dup = existing.find((e) => e.sourceLibraryId === input.sourceLibraryId);
    if (dup) {
      return { epiphany: dup, epiphanies: webListEpiphanies() };
    }
  }
  const now = new Date().toISOString();
  const tendedCount =
    typeof input.tendedCount === "number" ? Math.max(0, Math.floor(input.tendedCount)) : 0;
  const epiphany: EpiphanyRecord = {
    id: uid("epi"),
    insight: input.insight.trim().slice(0, 420),
    context: (input.context || "").trim().slice(0, 800),
    theme: input.theme || "perspective",
    sourceAuthor: input.sourceAuthor || null,
    sourceLibraryId: input.sourceLibraryId || null,
    entryDate: input.entryDate || now.slice(0, 10),
    pinned: Boolean(input.pinned),
    tendedCount,
    lastTendedAt: input.lastTendedAt ?? (tendedCount > 0 ? now : null),
    archived: false,
    createdAt: now,
  };
  const updated = [epiphany, ...existing].slice(0, 500);
  writeJson(KEYS.epiphanies, updated);
  return { epiphany, epiphanies: webListEpiphanies() };
}

export function webUpdateEpiphany(
  id: string,
  patch: {
    pinned?: boolean;
    archived?: boolean;
    insight?: string;
    context?: string;
    theme?: EpiphanyThemeId;
  }
): EpiphanyRecord[] {
  const updated = readJson<EpiphanyRecord[]>(KEYS.epiphanies, []).map((e) =>
    e.id === id
      ? {
          ...e,
          pinned: patch.pinned !== undefined ? patch.pinned : e.pinned,
          archived: patch.archived !== undefined ? patch.archived : Boolean(e.archived),
          insight:
            patch.insight !== undefined ? patch.insight.trim() || e.insight : e.insight,
          context: patch.context !== undefined ? patch.context.trim() : e.context,
          theme: patch.theme !== undefined ? patch.theme : e.theme,
        }
      : e
  );
  writeJson(KEYS.epiphanies, updated);
  return webListEpiphanies();
}

export function webTendEpiphany(id: string): EpiphanyRecord[] {
  const now = new Date().toISOString();
  const updated = readJson<EpiphanyRecord[]>(KEYS.epiphanies, []).map((e) =>
    e.id === id
      ? {
          ...e,
          tendedCount: (e.tendedCount ?? 0) + 1,
          lastTendedAt: now,
        }
      : e
  );
  writeJson(KEYS.epiphanies, updated);
  return webListEpiphanies();
}

export function webDeleteEpiphany(id: string): EpiphanyRecord[] {
  recordSyncTombstone("epiphanies", id);
  const updated = readJson<EpiphanyRecord[]>(KEYS.epiphanies, []).filter((e) => e.id !== id);
  writeJson(KEYS.epiphanies, updated);
  return webListEpiphanies();
}

export function webLoadEpiphanyLibraryState(): {
  unlockedIds: string[];
  lastDailyTurnDate: string | null;
  browseAll: boolean;
} {
  return readJson(KEYS.epiphanyLibrary, {
    unlockedIds: [],
    lastDailyTurnDate: null,
    browseAll: false,
  });
}

export function webSaveEpiphanyLibraryState(next: {
  unlockedIds: string[];
  lastDailyTurnDate: string | null;
  browseAll: boolean;
}) {
  writeJson(KEYS.epiphanyLibrary, next);
}

export function webGetEpiphanyActivityCounts() {
  return {
    checkIns: webListCheckIns(500).length,
    wins: webListWins().length,
    practice: webListPractice().length,
    assessments: webListAssessments().length,
    personalEpiphanies: webListEpiphanies().filter((e) => !e.sourceLibraryId).length,
  };
}

// ---------- Soft Spots ----------
export function webListSoftSpots(): SoftSpotRecord[] {
  const list = readJson<SoftSpotRecord[]>(KEYS.softSpots, []);
  const hasExplicitOrder = list.some((s) => typeof s.sortOrder === "number");
  return [...list].sort((a, b) => {
    if (hasExplicitOrder) {
      const ao = typeof a.sortOrder === "number" ? a.sortOrder : Number.MAX_SAFE_INTEGER;
      const bo = typeof b.sortOrder === "number" ? b.sortOrder : Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
    }
    return (
      b.updatedAt.localeCompare(a.updatedAt) ||
      b.createdAt.localeCompare(a.createdAt)
    );
  });
}

export function webAddSoftSpot(input: {
  title: string;
  emblem?: SoftSpotEmblemId;
  stage?: SoftSpotStage;
  gentleAnchor?: string;
  protecting?: string;
  bodyCues?: string[];
  oldReflexes?: string[];
  dimension?: string | null;
  handledCount?: number;
  lastHandledAt?: string | null;
}): { softSpot: SoftSpotRecord; softSpots: SoftSpotRecord[] } {
  const now = new Date().toISOString();
  const existing = readJson<SoftSpotRecord[]>(KEYS.softSpots, []);
  const minOrder = existing.reduce(
    (min, s) => (typeof s.sortOrder === "number" && s.sortOrder < min ? s.sortOrder : min),
    0
  );
  const handledCount =
    typeof input.handledCount === "number" ? Math.max(0, Math.floor(input.handledCount)) : 0;
  const softSpot: SoftSpotRecord = {
    id: uid("soft"),
    title: input.title.trim(),
    emblem: input.emblem || "pebble",
    stage: input.stage || "tender",
    gentleAnchor: (input.gentleAnchor || "").trim(),
    protecting: (input.protecting || "").trim(),
    bodyCues: input.bodyCues || [],
    oldReflexes: input.oldReflexes || [],
    dimension: input.dimension ?? null,
    visitedCount: 0,
    handledCount,
    lastVisitedAt: null,
    lastHandledAt: input.lastHandledAt ?? (handledCount > 0 ? now : null),
    sortOrder: existing.length > 0 ? minOrder - 1 : 0,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
  const updated = [softSpot, ...existing].slice(0, 200);
  writeJson(KEYS.softSpots, updated);
  return { softSpot, softSpots: webListSoftSpots() };
}

export function webUpdateSoftSpot(
  id: string,
  patch: Partial<
    Pick<
      SoftSpotRecord,
      | "title"
      | "emblem"
      | "stage"
      | "gentleAnchor"
      | "protecting"
      | "bodyCues"
      | "oldReflexes"
      | "dimension"
      | "archived"
    >
  >
): SoftSpotRecord[] {
  const now = new Date().toISOString();
  const updated = readJson<SoftSpotRecord[]>(KEYS.softSpots, []).map((s) =>
    s.id === id ? { ...s, ...patch, updatedAt: now } : s
  );
  writeJson(KEYS.softSpots, updated);
  return webListSoftSpots();
}

export function webTouchSoftSpot(
  id: string,
  action: "visited" | "handled"
): SoftSpotRecord[] {
  const now = new Date().toISOString();
  const updated = readJson<SoftSpotRecord[]>(KEYS.softSpots, []).map((s) => {
    if (s.id !== id) return s;
    if (action === "visited") {
      return {
        ...s,
        visitedCount: s.visitedCount + 1,
        lastVisitedAt: now,
        updatedAt: now,
      };
    }
    return {
      ...s,
      handledCount: s.handledCount + 1,
      lastHandledAt: now,
      updatedAt: now,
    };
  });
  writeJson(KEYS.softSpots, updated);
  return webListSoftSpots();
}

export function webDeleteSoftSpot(id: string): SoftSpotRecord[] {
  recordSyncTombstone("patterns", id);
  const updated = readJson<SoftSpotRecord[]>(KEYS.softSpots, []).filter(
    (s) => s.id !== id
  );
  writeJson(KEYS.softSpots, updated);
  return webListSoftSpots();
}

export function webReorderSoftSpots(orderedIds: string[]): SoftSpotRecord[] {
  const rank = new Map(orderedIds.map((id, idx) => [id, idx]));
  const list = readJson<SoftSpotRecord[]>(KEYS.softSpots, []);
  const updated = list.map((s) => ({
    ...s,
    sortOrder: rank.has(s.id) ? rank.get(s.id)! : orderedIds.length + 10,
  }));
  writeJson(KEYS.softSpots, updated);
  return webListSoftSpots();
}

// ---------- Connections & Resource Bookmarks ----------
function sanitizeWebUrl(raw?: string): string {
  const s = (raw || "").trim().slice(0, 600);
  if (!s) return "";
  const candidate = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

function sanitizeConnectionTags(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const clean = item.trim().replace(/\s+/g, " ").slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

export function webListConnections(): CareConnectionRecord[] {
  const list = readJson<CareConnectionRecord[]>(KEYS.connections, []);
  return list
    .map((c) => ({
      ...c,
      tags: sanitizeConnectionTags(c.tags),
    }))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function webAddConnection(input: {
  groupType: CareConnectionGroup;
  name: string;
  role?: string;
  cadence?: string;
  contactNote?: string;
  url?: string;
  notes?: string;
  nextSessionNotes?: string;
  tags?: string[];
  lastReachedOutAt?: string | null;
}): { connection: CareConnectionRecord; connections: CareConnectionRecord[] } {
  const now = new Date().toISOString();
  const connection: CareConnectionRecord = {
    id: uid("conn"),
    groupType: input.groupType,
    name: input.name.trim(),
    role: (input.role || "").trim(),
    cadence: (input.cadence || "").trim(),
    contactNote: (input.contactNote || "").trim(),
    url: sanitizeWebUrl(input.url),
    notes: (input.notes || "").trim(),
    nextSessionNotes: (input.nextSessionNotes || "").trim(),
    tags: sanitizeConnectionTags(input.tags),
    lastReachedOutAt: input.lastReachedOutAt ?? null,
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };
  const updated = [connection, ...readJson<CareConnectionRecord[]>(KEYS.connections, [])].slice(
    0,
    200
  );
  writeJson(KEYS.connections, updated);
  return { connection, connections: webListConnections() };
}

export function webUpdateConnection(
  id: string,
  patch: Partial<
    Pick<
      CareConnectionRecord,
      | "name"
      | "role"
      | "cadence"
      | "contactNote"
      | "url"
      | "notes"
      | "nextSessionNotes"
      | "tags"
      | "lastReachedOutAt"
      | "pinned"
    >
  > & { touchReachedOut?: boolean }
): CareConnectionRecord[] {
  const now = new Date().toISOString();
  const updated = readJson<CareConnectionRecord[]>(KEYS.connections, []).map((c) => {
    if (c.id !== id) return c;
    return {
      ...c,
      name: patch.name !== undefined ? patch.name.trim() || c.name : c.name,
      role: patch.role !== undefined ? patch.role.trim() : c.role,
      cadence: patch.cadence !== undefined ? patch.cadence.trim() : c.cadence,
      contactNote:
        patch.contactNote !== undefined ? patch.contactNote.trim() : c.contactNote,
      url: patch.url !== undefined ? sanitizeWebUrl(patch.url) : c.url,
      notes: patch.notes !== undefined ? patch.notes.trim() : c.notes,
      nextSessionNotes:
        patch.nextSessionNotes !== undefined
          ? patch.nextSessionNotes.trim()
          : c.nextSessionNotes,
      tags:
        patch.tags !== undefined
          ? sanitizeConnectionTags(patch.tags)
          : sanitizeConnectionTags(c.tags),
      lastReachedOutAt: patch.touchReachedOut
        ? now
        : patch.lastReachedOutAt !== undefined
          ? patch.lastReachedOutAt
          : c.lastReachedOutAt,
      pinned: patch.pinned !== undefined ? patch.pinned : c.pinned,
      updatedAt: now,
    };
  });
  writeJson(KEYS.connections, updated);
  return webListConnections();
}

export function webDeleteConnection(id: string): CareConnectionRecord[] {
  recordSyncTombstone("connections", id);
  const updated = readJson<CareConnectionRecord[]>(KEYS.connections, []).filter(
    (c) => c.id !== id
  );
  writeJson(KEYS.connections, updated);
  return webListConnections();
}

export function webListBookmarks(): ResourceBookmarkRecord[] {
  const list = readJson<ResourceBookmarkRecord[]>(KEYS.bookmarks, []);
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function webAddBookmark(input: {
  kind: ResourceBookmarkKind;
  title: string;
  author?: string;
  url?: string;
  note?: string;
  status?: ResourceBookmarkStatus;
}): { bookmark: ResourceBookmarkRecord; bookmarks: ResourceBookmarkRecord[] } {
  const now = new Date().toISOString();
  const bookmark: ResourceBookmarkRecord = {
    id: uid("bm"),
    kind: input.kind,
    title: input.title.trim(),
    author: (input.author || "").trim(),
    url: sanitizeWebUrl(input.url),
    note: (input.note || "").trim(),
    status: input.status || "saved",
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };
  const updated = [bookmark, ...readJson<ResourceBookmarkRecord[]>(KEYS.bookmarks, [])].slice(
    0,
    300
  );
  writeJson(KEYS.bookmarks, updated);
  return { bookmark, bookmarks: webListBookmarks() };
}

export function webUpdateBookmark(
  id: string,
  patch: Partial<
    Pick<
      ResourceBookmarkRecord,
      "kind" | "title" | "author" | "url" | "note" | "status" | "pinned"
    >
  >
): ResourceBookmarkRecord[] {
  const now = new Date().toISOString();
  const updated = readJson<ResourceBookmarkRecord[]>(KEYS.bookmarks, []).map((b) => {
    if (b.id !== id) return b;
    return {
      ...b,
      kind: patch.kind ?? b.kind,
      title: patch.title !== undefined ? patch.title.trim() || b.title : b.title,
      author: patch.author !== undefined ? patch.author.trim() : b.author,
      url: patch.url !== undefined ? sanitizeWebUrl(patch.url) : b.url,
      note: patch.note !== undefined ? patch.note.trim() : b.note,
      status: patch.status ?? b.status,
      pinned: patch.pinned !== undefined ? patch.pinned : b.pinned,
      updatedAt: now,
    };
  });
  writeJson(KEYS.bookmarks, updated);
  return webListBookmarks();
}

export function webDeleteBookmark(id: string): ResourceBookmarkRecord[] {
  recordSyncTombstone("bookmarks", id);
  const updated = readJson<ResourceBookmarkRecord[]>(KEYS.bookmarks, []).filter(
    (b) => b.id !== id
  );
  writeJson(KEYS.bookmarks, updated);
  return webListBookmarks();
}

// ---------- Export & Wipe ----------
export function webBuildExport(format: "json" | "markdown"): {
  filename: string;
  mime: string;
  content: string;
} {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const { markers, history } = webListMarkers();
  const checkIns = webListCheckIns(500);
  const assessments = webListAssessments();
  const practice = webListPractice();
  const biometrics = webListBiometrics().biometrics;
  const reviews = webListReviews();
  const wins = webListWins();
  const softSpots = webListSoftSpots();
  const epiphanies = webListEpiphanies();
  const connections = webListConnections();
  const bookmarks = webListBookmarks();

  if (format === "markdown") {
    const lines = [
      `# LoveMyself - Private Emotional Maturity Export`,
      `Exported: ${new Date().toISOString()}`,
      ``,
      `## My Epiphanies (${epiphanies.length})`,
      ...epiphanies.map(
        (e) =>
          `- **${e.entryDate}** - ${e.insight}${e.sourceAuthor ? ` (${e.sourceAuthor})` : ""}${e.context ? ` _(${e.context})_` : ""}`
      ),
      ``,
      `## My Small Wins (${wins.length})`,
      ...wins.map(
        (w) =>
          `- **${w.winDate}** - ${w.title}${w.note ? ` _(${w.note})_` : ""}`
      ),
      ``,
      `## Patterns (${softSpots.length})`,
      ...softSpots.map(
        (s) =>
          `- **${s.title}** [${s.stage}]${s.gentleAnchor ? ` - Anchor: ${s.gentleAnchor}` : ""}${s.protecting ? ` _(${s.protecting})_` : ""}`
      ),
      ``,
      `## Weekly Quiz History (${assessments.length})`,
      ...assessments.map(
        (a) => `- **${a.createdAt.slice(0, 10)}** - ${a.overallScore}% (${a.archetypeName})`
      ),
      ``,
      `## 20 Signs of Emotional Maturity`,
      `| # | Sign | Status | Takeaway |`,
      `|---|------|--------|----------|`,
      ...markers.map(
        (m) => `| ${m.number} | ${m.sign} | ${m.status} | ${m.takeaway} |`
      ),
      ``,
      `## Reflections (${checkIns.length})`,
      ...checkIns.map(
        (c) => `### ${c.entryDate} - Stress ${c.anxietyScore}/10\n${c.journalText || "(no note)"}\n`
      ),
    ];
    return {
      filename: `lovemyself-export-${stamp}.md`,
      mime: "text/markdown;charset=utf-8",
      content: lines.join("\n"),
    };
  }

  let yearbook: unknown = undefined;
  let ourselvesSpaces: unknown = undefined;
  if (typeof window !== "undefined") {
    try {
      const ybRaw = window.localStorage.getItem("lovemyself_yearbook_v1");
      if (ybRaw) yearbook = JSON.parse(ybRaw);
    } catch {
      // ignore
    }
    try {
      const csRaw = window.localStorage.getItem("loveourselves_spaces_v2");
      if (csRaw) {
        const parsed = JSON.parse(csRaw) as {
          spaces?: Array<{ id: string }>;
          dataBySpace?: Record<string, Record<string, unknown>>;
        };
        if (Array.isArray(parsed.spaces)) {
          ourselvesSpaces = parsed.spaces.map((space) => ({
            space,
            ...(parsed.dataBySpace?.[space.id] || {}),
          }));
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    filename: `lovemyself-backup-${stamp}.json`,
    mime: "application/json;charset=utf-8",
    content: JSON.stringify(
      {
        app: "LoveMyself",
        exportedAt: new Date().toISOString(),
        assessments,
        checkIns,
        practice,
        markers,
        markerHistory: history,
        biometrics,
        reviews,
        wins,
        softSpots,
        epiphanies,
        connections,
        bookmarks,
        ...(yearbook ? { yearbook } : {}),
        ...(ourselvesSpaces ? { ourselvesSpaces } : {}),
      },
      null,
      2
    ),
  };
}

export function webWipeAllData() {
  if (typeof window === "undefined") return;
  const knownKeys = new Set<string>([
    ...Object.values(KEYS),
    "loveourselves_data_v1",
    "loveourselves_spaces_v2",
    "loveourselves_active_space_id_v1",
    "loveourselves_hidden_v1",
    "loveourselves_spaces_cache_v1",
    "lovemyself_personal_names_v1",
    "lovemyself_active_space_v1",
    "mirror_offline_api_cache_v1",
    "mirror_offline_queue_v1",
    "lovemyself_offline_cache_v1",
    "lovemyself_offline_queue_v1",
    "lovemyself_monthly_rollups_v1",
    "lovemyself_mind_canvas_v1",
    "lovemyself_cloud_sync_v1",
    "lovemyself_privacy_lock_v1",
    "lovemyself_flashcards_v1",
    "lovemyself_yearbook_v1",
    "lovemyself_appendix_reviews_v1",
    "lovemyself_web_talk_messages_v1",
    "loveourselves_web_talk_messages_v1",
    "lovemyself_workspace_prefs_v1",
    "lovemyself_storage_prefs_v1",
    "lovemyself_sync_tombstones_v1",
  ]);
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (knownKeys.has(k) ||
          k.startsWith("lovemyself_") ||
          k.startsWith("loveourselves_") ||
          k.startsWith("mirror_"))
      ) {
        window.localStorage.removeItem(k);
      }
    }
  } catch {
    for (const key of knownKeys) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore
      }
    }
  }
  try {
    window.sessionStorage.removeItem("lovemyself_privacy_unlocked_v1");
  } catch {
    // ignore
  }
  void clearDeepArchive();
}
