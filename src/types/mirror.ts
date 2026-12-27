export type MarkerStatus = "strong" | "building" | "focus" | "therapy";

export interface MaturityMarker {
  id: number;
  number: number;
  sign: string;
  status: MarkerStatus;
  takeaway: string;
  notes: string;
  category: string;
  updatedAt: string;
}

export interface MarkerHistoryEntry {
  id: number;
  markerId: number;
  previousStatus: MarkerStatus | null;
  newStatus: MarkerStatus;
  note: string;
  recordedAt: string;
}

export type BodyRegionId =
  | "head"
  | "jaw"
  | "neck_shoulders"
  | "chest"
  | "stomach"
  | "hands"
  | "lower_back";

export interface BodyTensionPoint {
  region: BodyRegionId;
  intensity: 1 | 2 | 3; // 1 = mild, 2 = moderate, 3 = intense
}

export interface ProsodyMetrics {
  speechRateWpm: number;
  pauseRatio: number; // 0-1
  longPauseCount: number;
  pitchMeanHz: number;
  pitchVarianceHz: number;
  energyVariance: number;
  facialTensionIndex?: number; // 0-100 correlative indicator
  gazeStabilityIndex?: number; // 0-100 correlative indicator
  browTensionAvg?: number; // 0-100 from MediaPipe blendshapes
  jawBracingAvg?: number; // 0-100 from MediaPipe blendshapes
  blinkRatePerMin?: number; // blinks per minute
  calmnessIndex?: number; // 0-100 composite calm correlate
  headPitchAvg?: number; // degrees
  headYawAvg?: number; // degrees
  stressCorrelateScore: number; // 0-100 composite correlative indicator
  durationSec: number;
}

export interface LinguisticEvidence {
  dimension:
    | "defensiveness"
    | "hedging"
    | "over_explaining"
    | "blame_shifting"
    | "restraint";
  quote: string;
  rationale: string;
}

export interface SuggestedMarkerLink {
  markerId: number;
  reason: string;
}

export interface LinguisticAnalysis {
  id: string;
  checkInId: string;
  createdAt: string;
  engine: string;
  defensiveness: number;
  hedging: number;
  overExplaining: number;
  blameShifting: number;
  restraint: number;
  emotionalMaturitySignal: number;
  evidence: LinguisticEvidence[];
  summary: string;
  suggestedMarkers: SuggestedMarkerLink[];
}

export interface CheckInRecord {
  id: string;
  entryDate: string;
  createdAt: string;
  updatedAt: string;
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
  mediaPath: string | null;
  mediaType: "audio" | "video" | null;
  mediaDurationSec: number | null;
  transcript: string | null;
  transcriptSource: "whisper.cpp" | "manual" | "none" | null;
  prosody: ProsodyMetrics | null;
  isDemo: boolean;
  analysis?: LinguisticAnalysis | null;
}

export interface BiometricRecord {
  id: string;
  date: string;
  source: string;
  sleepScore: number | null;
  readinessScore: number | null;
  activityScore: number | null;
  hrvMs: number | null;
  restingHr: number | null;
  sleepDurationHours: number | null;
  deepSleepMinutes: number | null;
  remSleepMinutes: number | null;
  tempDeviationC: number | null;
  importedAt: string;
  isDemo: boolean;
}

export interface ReviewBlindSpot {
  title: string;
  detail: string;
  evidenceQuote?: string;
}

export interface ReviewProgressMarker {
  title: string;
  detail: string;
  markerId?: number;
}

export interface ReviewSkillRep {
  title: string;
  protocol: string;
  targetMarkerId?: number;
}

export interface PatternReviewRecord {
  id: string;
  periodType: "weekly" | "monthly" | "custom";
  startDate: string;
  endDate: string;
  createdAt: string;
  engine: string;
  checkInCount: number;
  headline: string;
  blindSpots: ReviewBlindSpot[];
  progressMarkers: ReviewProgressMarker[];
  skillReps: ReviewSkillRep[];
  biometricInsight: string;
  markdownReport: string;
  isDemo: boolean;
}

export interface SmallWinRecord {
  id: string;
  title: string;
  note: string;
  sticker:
    | "daisy"
    | "smiley"
    | "sprout"
    | "star"
    | "heart"
    | "sun"
    | "cloud"
    | "tulip";
  winDate: string; // YYYY-MM-DD
  pinned: boolean;
  createdAt: string;
}

export type EpiphanyThemeId =
  | "boundaries"
  | "self_compassion"
  | "love_repair"
  | "letting_go"
  | "perspective"
  | "courage"
  | "presence"
  | "growth";

export interface EpiphanyRecord {
  id: string;
  insight: string;
  context: string;
  theme: EpiphanyThemeId;
  sourceAuthor: string | null;
  sourceLibraryId: string | null;
  entryDate: string; // YYYY-MM-DD
  pinned: boolean;
  tendedCount?: number;
  lastTendedAt?: string | null;
  archived?: boolean;
  createdAt: string;
}

export type SoftSpotStage = "tender" | "noticing" | "softening";

export type SoftSpotEmblemId =
  | "pebble"
  | "raindrop"
  | "leaf"
  | "cloud"
  | "shell"
  | "candle";

export interface SoftSpotRecord {
  id: string;
  title: string;
  emblem: SoftSpotEmblemId;
  stage: SoftSpotStage;
  gentleAnchor: string;
  protecting: string;
  bodyCues: string[];
  oldReflexes: string[];
  dimension: string | null;
  visitedCount: number;
  handledCount: number;
  lastVisitedAt: string | null;
  lastHandledAt: string | null;
  sortOrder?: number;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LocalSettings {
  ollamaBaseUrl: string;
  ollamaModel: string;
  whisperBinPath: string;
  whisperModelPath: string;
  sfxEnabled: boolean;
  encryptionHint: string;
}

export const FEELING_WORD_PALETTE: Record<
  "still" | "steady" | "stirred" | "heavy" | "flooded",
  string[]
> = {
  still: ["Peaceful", "Relieved", "Grateful", "Clear", "Connected", "Rested"],
  steady: ["Grounded", "Hopeful", "Content", "Patient", "Focused", "Capable"],
  stirred: ["Tender", "Reflective", "Uncertain", "Wistful", "Stretched", "Quiet"],
  heavy: ["Guarded", "Frustrated", "Stung", "Restless", "Pressured", "Lonely"],
  flooded: ["Flooded", "Drained", "Anxious", "Raw", "Ashamed", "Shut down"],
};

export const CONTEXT_TAG_OPTIONS = [
  { id: "caffeine", label: "Caffeine", category: "substance" },
  { id: "alcohol", label: "Alcohol", category: "substance" },
  { id: "poor_sleep", label: "Poor Sleep", category: "somatic" },
  { id: "social_stress", label: "Social Stress", category: "relational" },
  { id: "conflict", label: "Conflict", category: "relational" },
  { id: "work_pressure", label: "Work Pressure", category: "environment" },
  { id: "boundary_held", label: "Boundary Held", category: "growth" },
  { id: "therapy", label: "Therapy", category: "growth" },
  { id: "exercise", label: "Movement", category: "somatic" },
  { id: "solitude", label: "Quiet Solitude", category: "somatic" },
] as const;

export const BODY_REGIONS: { id: BodyRegionId; label: string; cue: string }[] = [
  { id: "head", label: "Forehead / Temples", cue: "Rumination, hypervigilance" },
  { id: "jaw", label: "Jaw / Throat", cue: "Withheld words, bracing" },
  { id: "neck_shoulders", label: "Neck & Shoulders", cue: "Carrying control or responsibility" },
  { id: "chest", label: "Chest / Heart", cue: "Urgency, hurt, armor" },
  { id: "stomach", label: "Stomach / Gut", cue: "Dread, anticipatory fear" },
  { id: "hands", label: "Hands / Forearms", cue: "Impulse to react or text" },
  { id: "lower_back", label: "Lower Back", cue: "Fatigue, guarded posture" },
];

export type CareConnectionGroup = "care_team" | "support_circle";

export interface CareConnectionRecord {
  id: string;
  groupType: CareConnectionGroup;
  name: string;
  role: string;
  cadence: string;
  contactNote: string;
  url: string;
  notes: string;
  nextSessionNotes: string;
  tags: string[];
  lastReachedOutAt: string | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ResourceBookmarkKind = "book" | "article" | "video" | "podcast";
export type ResourceBookmarkStatus = "saved" | "in_progress" | "finished";

export interface ResourceBookmarkRecord {
  id: string;
  kind: ResourceBookmarkKind;
  title: string;
  author: string;
  url: string;
  note: string;
  status: ResourceBookmarkStatus;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}
