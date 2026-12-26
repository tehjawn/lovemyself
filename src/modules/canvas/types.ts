import type { DimensionId } from "@/modules/assessment/types";
import type {
  CheckInRecord,
  EpiphanyRecord,
  SmallWinRecord,
  SoftSpotEmblemId,
  SoftSpotRecord,
  SoftSpotStage,
} from "@/types/mirror";
import type { WinStickerId } from "@/components/WinStickers";

export type CanvasNodeKind =
  | "pattern"
  | "epiphany"
  | "win"
  | "skill"
  | "pulse"
  | "note";

export type CanvasNoteTint = "oat" | "sage" | "clay" | "mist";

export type CanvasEdgeRelation =
  | "soothes"
  | "sparks"
  | "teaches"
  | "grows"
  | "mirrors";

export interface CanvasNode {
  id: string;
  kind: CanvasNodeKind;
  refId?: string;
  x: number;
  y: number;
  title: string;
  body?: string;
  tint?: CanvasNoteTint;
  // Optional lightweight visual metadata
  stage?: SoftSpotStage;
  emblem?: SoftSpotEmblemId;
  sticker?: WinStickerId;
  dimension?: DimensionId;
  score?: number;
  tendedCount?: number;
  lastTendedAt?: string | null;
  themeLabel?: string;
  dateLabel?: string;
}

export interface CanvasEdge {
  id: string;
  fromId: string;
  toId: string;
  relation: CanvasEdgeRelation;
  label?: string;
}

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface CanvasDocument {
  version: 1;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport: CanvasViewport;
  updatedAt: string;
}

export interface JourneyCanvasSources {
  patterns: SoftSpotRecord[];
  epiphanies: EpiphanyRecord[];
  wins: SmallWinRecord[];
  pulses: CheckInRecord[];
  skillScores: Partial<Record<DimensionId, number>>;
}

export const EDGE_RELATION_META: Record<
  CanvasEdgeRelation,
  {
    id: CanvasEdgeRelation;
    label: string;
    stroke: string;
    pillClass: string;
    description: string;
  }
> = {
  soothes: {
    id: "soothes",
    label: "soothes",
    stroke: "#99a78d",
    pillClass: "border-emerald-400/35 bg-emerald-500/14 text-emerald-200",
    description: "Helps calm or soften this",
  },
  sparks: {
    id: "sparks",
    label: "sparks",
    stroke: "#c88e7f",
    pillClass: "border-rose-400/35 bg-rose-500/14 text-rose-200",
    description: "Often triggers or stirs this",
  },
  teaches: {
    id: "teaches",
    label: "teaches",
    stroke: "#d4bda0",
    pillClass: "border-amber-400/35 bg-amber-500/14 text-amber-200",
    description: "Led to this insight or learning",
  },
  grows: {
    id: "grows",
    label: "grows",
    stroke: "#a89ab0",
    pillClass: "border-violet-400/35 bg-violet-500/14 text-violet-200",
    description: "Strengthens this skill or win",
  },
  mirrors: {
    id: "mirrors",
    label: "mirrors",
    stroke: "#a3b2ba",
    pillClass: "border-cyan-400/35 bg-cyan-500/14 text-cyan-200",
    description: "Reflects an inner/outer echo",
  },
};

export const EDGE_RELATION_LIST: CanvasEdgeRelation[] = [
  "soothes",
  "sparks",
  "teaches",
  "grows",
  "mirrors",
];

export const NOTE_TINT_STYLES: Record<
  CanvasNoteTint,
  { label: string; cardClass: string; dotClass: string }
> = {
  oat: {
    label: "Oat",
    cardClass: "border-amber-300/28 bg-amber-500/[0.08]",
    dotClass: "bg-amber-300",
  },
  sage: {
    label: "Sage",
    cardClass: "border-emerald-300/28 bg-emerald-500/[0.08]",
    dotClass: "bg-emerald-300",
  },
  clay: {
    label: "Clay",
    cardClass: "border-rose-300/28 bg-rose-500/[0.08]",
    dotClass: "bg-rose-300",
  },
  mist: {
    label: "Mist",
    cardClass: "border-cyan-300/28 bg-cyan-500/[0.08]",
    dotClass: "bg-cyan-300",
  },
};

export const CANVAS_CARD_WIDTH = 264;
export const CANVAS_CARD_HEIGHT = 168;

/**
 * Conservative height estimate for a canvas card at default Large (18px) scale,
 * ensuring automatic layouts and bezier edge anchors never overlap cards.
 */
export function estimateNodeHeight(node: CanvasNode): number {
  const titleLines = Math.min(3, Math.max(1, Math.ceil((node.title || "").length / 26)));
  const bodyLines = node.body
    ? Math.min(2, Math.max(1, Math.ceil(node.body.length / 34)))
    : 0;
  const hasFooter = node.kind === "pattern" || node.kind === "epiphany";

  const base = 74; // padding + top emblem/badge row
  const titlePx = titleLines * 24;
  const bodyPx = bodyLines > 0 ? bodyLines * 19 + 8 : 0;
  const footerPx = hasFooter ? 38 : 0;

  return Math.min(276, Math.max(128, base + titlePx + bodyPx + footerPx));
}
