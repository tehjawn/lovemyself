import type {
  BiometricRecord,
  CheckInRecord,
  MaturityMarker,
} from "@/types/mirror";

export interface PatternReviewPromptInput {
  periodType: "weekly" | "monthly" | "custom";
  startDate: string;
  endDate: string;
  checkIns: CheckInRecord[];
  biometrics: BiometricRecord[];
  markers: MaturityMarker[];
}

export function buildPatternReviewSystemPrompt(): string {
  return `You are Mirror, a warm, honest, grounded offline reflection companion.
Synthesize the user's check-ins, feelings, somatic tension moments, and rest patterns into a human, feeling-centered reflection chapter. Speak like a thoughtful friend who listens deeply - never clinical, never scolding, and avoid quoting raw numeric scores, averages, or percentages (like "84/100" or "4.2/10") in your prose. Focus on how life actually felt, what softened, and what felt tender.

Focus on:
1. Blind Spots / Tender Edges (1-2 gentle patterns where tension, over-explaining, guarding, or rushing slipped through - include a real quote from their entries when available).
2. Progress Markers / What's Been Steadying (2 warm, concrete observations of emotional steadiness, honesty, or self-care).
3. Gentle Threads Forward (2 simple, low-friction everyday invitations for the coming stretch).
4. Biometric Insight (1-2 warm sentences about rest and emotional steadiness, without clinical jargon).

Return ONLY valid JSON with this exact schema:
{
  "headline": "One warm, poetic headline sentence capturing how this stretch felt (no numbers or scores)",
  "blindSpots": [
    { "title": "string", "detail": "string", "evidenceQuote": "string" }
  ],
  "progressMarkers": [
    { "title": "string", "detail": "string", "markerId": 1 }
  ],
  "skillReps": [
    { "title": "string", "protocol": "string", "targetMarkerId": 2 }
  ],
  "biometricInsight": "string",
  "markdownReport": "Concise markdown summary of the full reflection"
}`;
}

export function buildPatternReviewUserPrompt(input: PatternReviewPromptInput): string {
  const focusMarkers = input.markers
    .filter((m) => m.status === "focus" || m.status === "therapy")
    .map((m) => `${m.sign} - ${m.takeaway}`)
    .join("\n");

  const entriesSummary = input.checkIns
    .map((c) => {
      const a = c.analysis;
      return [
        `Date: ${c.entryDate} | Feelings: ${(c.feelingWords || []).join(", ") || "not named"} | Tags: ${c.contextTags.join(", ") || "none"}`,
        `Trigger: ${c.triggerText || "-"} | Fear: ${c.underlyingFear || "-"} | Calm Pause: ${c.restraintWin || "-"}`,
        `Journal/Transcript: ${(c.journalText + " " + (c.transcript || "")).trim().slice(0, 420)}`,
        a
          ? `Tone signals -> Defensiveness:${a.defensiveness}, Hedging:${a.hedging}, Over-explaining:${a.overExplaining}, Steadiness:${a.restraint}`
          : "No tone signals",
      ].join("\n");
    })
    .join("\n---\n");

  const bioSummary = input.biometrics
    .slice(0, 21)
    .map(
      (b) =>
        `${b.date}: Sleep=${b.sleepScore ?? "-"}, Readiness=${b.readinessScore ?? "-"}, HRV=${b.hrvMs ?? "-"}ms, Hours=${b.sleepDurationHours ?? "-"}h`
    )
    .join("\n");

  return `Period: ${input.periodType.toUpperCase()} (${input.startDate} to ${input.endDate})
Total Check-Ins: ${input.checkIns.length}

Active Focus & Therapy Markers:
${focusMarkers}

Biometrics (Oura / Local Context):
${bioSummary || "(No biometric data in range)"}

Check-In Logs:
${entriesSummary || "(No check-ins in range)"}

Return ONLY valid JSON.`;
}
