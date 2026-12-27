import type { PartnerSpeaker, PersonalNames } from "@/lib/appSpace";
import type { CouplesPillarId } from "@/modules/couples/pillars";
import type { WinStickerId } from "@/components/WinStickers";
import type { SoftSpotEmblemId } from "@/types/mirror";

export interface CouplesPulseRecord {
  id: string;
  entryDate: string;
  createdAt: string;
  speaker: PartnerSpeaker;
  connectionScore: number; // 1-5
  tags: string[];
  gratitudeNote: string;
  needNote: string;
  loopIds: string[];
}

export interface CouplesAssessmentRecord {
  id: string;
  createdAt: string;
  speaker: PartnerSpeaker;
  overallScore: number;
  pillarScores: Record<CouplesPillarId, number>;
  answers: Record<number, number>;
  archetypeName: string;
}

export interface CouplesAppreciationRecord {
  id: string;
  author: PartnerSpeaker;
  title: string;
  note: string;
  sticker: WinStickerId;
  entryDate: string;
  pinned: boolean;
  createdAt: string;
}

export type CouplesLoopStage = "active" | "noticing" | "steadier";

export interface CouplesLoopRecord {
  id: string;
  title: string;
  emblem: SoftSpotEmblemId;
  stage: CouplesLoopStage;
  pauseSignal: string;
  partnerAFeels: string;
  partnerBFeels: string;
  repairRitual: string;
  pillar: CouplesPillarId | null;
  cameUpCount: number;
  repairedCount: number;
  lastRepairedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CouplesPracticeRecord {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  pillar: CouplesPillarId;
  score: number;
  feeling: string | null;
  createdAt: string;
}

export interface CouplesTalkSession {
  id: string;
  title: string;
  mode: "reflect" | "rehearse";
  includeContext: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CouplesTalkMessage {
  id: string;
  sessionId: string;
  role: "user" | "assistant";
  speaker: PartnerSpeaker;
  content: string;
  createdAt: string;
}

export interface CouplesPassRevealRecord {
  id: string;
  entryDate: string;
  promptId: string;
  promptText: string;
  partnerAAnswer: string;
  partnerBAnswer: string;
  createdAt: string;
}

export type CouplesSpaceStatus = "active" | "archived";

export interface CouplesSpaceRecord {
  id: string;
  partnerName: string;
  label: string;
  status: CouplesSpaceStatus;
  createdAt: string;
  archivedAt: string | null;
  updatedAt: string;
}

export interface CouplesSpaceCounts {
  pulses: number;
  assessments: number;
  appreciations: number;
  loops: number;
  practiceSessions: number;
  passReveals: number;
  talkSessions: number;
}

export interface CouplesSpaceSummary extends CouplesSpaceRecord {
  counts: CouplesSpaceCounts;
}

export interface CouplesDataBundle {
  spaceId?: string;
  space?: CouplesSpaceRecord | null;
  spaces?: CouplesSpaceSummary[];
  ourselvesHidden?: boolean;
  profile: PersonalNames;
  pulses: CouplesPulseRecord[];
  assessments: CouplesAssessmentRecord[];
  appreciations: CouplesAppreciationRecord[];
  loops: CouplesLoopRecord[];
  practiceSessions: CouplesPracticeRecord[];
  passReveals: CouplesPassRevealRecord[];
}

export interface CouplesSpaceSyncBundle {
  space: CouplesSpaceRecord;
  pulses: CouplesPulseRecord[];
  assessments: CouplesAssessmentRecord[];
  appreciations: CouplesAppreciationRecord[];
  loops: CouplesLoopRecord[];
  practiceSessions: CouplesPracticeRecord[];
  passReveals: CouplesPassRevealRecord[];
}
