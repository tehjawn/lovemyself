export type DimensionId =
  | "ownership"
  | "autonomy"
  | "deescalation"
  | "non_reactive"
  | "direct_expression"
  | "repair";

export type LikertValue = 1 | 2 | 3 | 4 | 5;

export interface AssessmentDimensionMeta {
  id: DimensionId;
  label: string;
  shortLabel: string;
  description: string;
  questionIds: number[];
}

export type AssessmentMode = "quick" | "thorough";

export interface AssessmentQuestion {
  id: number;
  dimension: DimensionId;
  text: string;
  reverse: boolean;
  quick?: boolean;
}

export interface DimensionScore {
  dimension: DimensionId;
  label: string;
  shortLabel: string;
  rawSum: number; // 5-25 (or 4-20 for legacy attempts)
  percent: number; // 0-100
}

export interface AssessmentArchetype {
  name: string;
  tagline: string;
  tone: "emerald" | "amber" | "rose" | "zinc";
}

export interface DetectedPattern {
  id: string;
  title: string;
  dimension: DimensionId;
  dimensionLabel: string;
  score: number;
  description: string;
}

export interface PlaybookScript {
  id: string;
  dimension: DimensionId;
  dimensionLabel: string;
  situation: string;
  script: string;
  whyItWorks: string;
}

import type { ClinicalFrameworkReading } from "./frameworks";

export interface HighlightedAnswerInsight {
  questionId: number;
  dimensionLabel: string;
  questionText: string;
  earnedPoints: number; // 1-5 after reverse adjustment
  observation: string;
  microPractice: string;
  replacementScript: string;
}

export interface AssessmentEvaluation {
  overallScore: number; // 0-100
  focusHeadline: string;
  dimensions: DimensionScore[];
  archetype: AssessmentArchetype;
  lowestDimensions: [DimensionScore, DimensionScore];
  highestDimension: DimensionScore;
  frameworks: ClinicalFrameworkReading[];
  patterns: DetectedPattern[];
  playbook: PlaybookScript[];
  highlightedInsight: HighlightedAnswerInsight;
}

export interface AssessmentAttempt {
  id: string;
  createdAt: string;
  overallScore: number;
  dimensionScores: Record<DimensionId, number>;
  answers: Record<number, LikertValue>;
  archetypeName: string;
}
