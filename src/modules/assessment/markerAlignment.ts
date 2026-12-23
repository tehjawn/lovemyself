import type { MarkerStatus, MaturityMarker } from "@/types/mirror";
import type { DimensionId, DimensionScore } from "./types";

/**
 * Maps each of the 6 Emotional Maturity Assessment dimensions to its
 * corresponding signs in Mirror's 20 Signs of Emotional Maturity.
 */
export const DIMENSION_MARKER_MAP: Record<DimensionId, number[]> = {
  ownership: [3, 13, 17],
  autonomy: [11, 15, 16],
  deescalation: [6, 18],
  non_reactive: [1, 17, 19],
  direct_expression: [2, 7, 20],
  repair: [3, 7, 10],
};

export interface MarkerAlignmentRecommendation {
  marker: MaturityMarker;
  dimension: DimensionId;
  dimensionLabel: string;
  dimensionScore: number;
  suggestedStatus: MarkerStatus | null; // null = already well aligned
  rationale: string;
}

/**
 * Compares the user's 6 quiz dimension scores against their current 20 Markers
 * and surfaces grounded, opt-in alignment suggestions (never auto-overwriting
 * markers set to "therapy", which represent deliberate deep work).
 */
export function computeMarkerAlignments(
  dimensions: DimensionScore[],
  markers: MaturityMarker[]
): MarkerAlignmentRecommendation[] {
  const markerByNumber = new Map(markers.map((m) => [m.number, m]));
  const seen = new Set<number>();
  const recommendations: MarkerAlignmentRecommendation[] = [];

  // Prioritize lowest-scoring dimensions first, then strongest dimensions for promotion wins
  const ordered = [
    ...dimensions.filter((d) => d.percent < 60).sort((a, b) => a.percent - b.percent),
    ...dimensions.filter((d) => d.percent >= 80).sort((a, b) => b.percent - a.percent),
    ...dimensions.filter((d) => d.percent >= 60 && d.percent < 80),
  ];

  for (const dim of ordered) {
    const linkedNumbers = DIMENSION_MARKER_MAP[dim.dimension] || [];
    for (const num of linkedNumbers) {
      if (seen.has(num)) continue;
      const marker = markerByNumber.get(num);
      if (!marker) continue;
      seen.add(num);

      let suggestedStatus: MarkerStatus | null = null;
      let rationale = `Aligned with ${dim.shortLabel} (${dim.percent}%).`;

      if (marker.status === "therapy") {
        rationale = `Kept in Therapy — ${dim.shortLabel} scored ${dim.percent}%.`;
      } else if (dim.percent < 50 && marker.status !== "focus") {
        suggestedStatus = "focus";
        rationale = `${dim.shortLabel} scored ${dim.percent}% — worth spotlighting as Focus.`;
      } else if (dim.percent >= 82 && marker.status !== "strong") {
        suggestedStatus = "strong";
        rationale = `${dim.shortLabel} scored ${dim.percent}% — ready to promote to Strong.`;
      } else if (dim.percent >= 65 && dim.percent < 82 && marker.status === "focus") {
        suggestedStatus = "building";
        rationale = `${dim.shortLabel} climbed to ${dim.percent}% — ready to move to Building.`;
      }

      recommendations.push({
        marker,
        dimension: dim.dimension,
        dimensionLabel: dim.shortLabel,
        dimensionScore: dim.percent,
        suggestedStatus,
        rationale,
      });
    }
  }

  // Sort actionable suggestions first, then lowest dimension score
  return recommendations
    .sort((a, b) => {
      const aAct = a.suggestedStatus ? 1 : 0;
      const bAct = b.suggestedStatus ? 1 : 0;
      if (aAct !== bAct) return bAct - aAct;
      return a.dimensionScore - b.dimensionScore;
    })
    .slice(0, 6);
}
