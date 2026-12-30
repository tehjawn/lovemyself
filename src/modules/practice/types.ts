import type { DimensionId } from "@/modules/assessment/types";

export type ChoiceQuality = "grounded" | "mixed" | "reactive";

export interface ScenarioChoice {
  id: string;
  label: string;
  quality: ChoiceQuality;
  points: 0 | 50 | 100;
  /** Concise 1-line realistic reaction from the other person */
  partnerReaction: string;
  /** Concise 1-line emotional maturity insight */
  insight: string;
  /** Which node id to branch to next (null = completes chain) */
  nextNodeId: string | null;
}

export interface ScenarioNode {
  id: string;
  stepNumber: number;
  context: string;
  speakerLine: string;
  /** When true, you open the conversation on this turn before the other person speaks */
  initiating?: boolean;
  choices: ScenarioChoice[];
}

export type ScenarioFormat = "text" | "scene";

export interface ScenarioChain {
  id: string;
  title: string;
  dimension: DimensionId;
  dimensionLabel: string;
  durationLabel: string;
  hook: string;
  /** "text" = text-message thread; "scene" = in-person/spoken branching scene */
  format?: ScenarioFormat;
  /** Optional warm closing message shown after the final turn completes */
  closingReply?: string;
  /** True when you proactively initiate the moment (e.g. voicing a desire, ask, boundary, or appreciation) */
  proactive?: boolean;
  featured?: boolean;
  isCustom?: boolean;
  promptContext?: string;
  createdAt?: string;
  nodes: ScenarioNode[];
}

export type PracticeFeeling = "steadier" | "clearer" | "challenging" | "tender";

export interface PracticeSessionRecord {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  dimension: DimensionId;
  score: number; // 0-100
  groundedChoices: number;
  totalSteps: number;
  feeling?: PracticeFeeling | null;
  createdAt: string;
}
