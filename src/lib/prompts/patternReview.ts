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
Synthesize the user's check-ins, linguistic scores, somatic tension patterns, Oura sleep/HRV biometrics, and 20 Emotional Maturity Markers into an uplifting, clear, non-judgmental pattern review. Speak like a thoughtful coach - never scolding or clinical-cold, always highlighting real progress alongside gentle growth edges.

Focus on:
1. Blind Spots (2-3 concrete patterns where reactivity, hedging, over-explaining, or perfectionism slipped through - include a real quote from their entries).
2. Progress Markers (2-3 specific wins showing growing emotional maturity, linked to marker IDs where relevant).
3. Concrete Skill-Building Reps (3 specific, low-friction behavioral reps for the coming period, written as clear "When X -> Do Y" protocols).
4. Biometric Insight (1-2 sentences correlating sleep, HRV, readiness, alcohol/caffeine with anxiety or defensiveness).

Return ONLY valid JSON with this exact schema:
{
  "headline": "One crisp headline sentence summarizing the period",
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
  "markdownReport": "Concise markdown summary of the full synthesis"
}`;
}

export function buildPatternReviewUserPrompt(input: PatternReviewPromptInput): string {
  const focusMarkers = input.markers
    .filter((m) => m.status === "focus" || m.status === "therapy")
    .map((m) => `#${m.number} [${m.status}] ${m.sign} - ${m.takeaway}`)
    .join("\n");

  const entriesSummary = input.checkIns
    .map((c) => {
      const a = c.analysis;
      return [
        `Date: ${c.entryDate} | Anxiety: ${c.anxietyScore}/10 | Mood: ${c.moodScore}/10 | Tags: ${c.contextTags.join(", ") || "none"}`,
        `Trigger: ${c.triggerText || "-"} | Fear: ${c.underlyingFear || "-"} | Restraint Win: ${c.restraintWin || "-"}`,
        `Journal/Transcript: ${(c.journalText + " " + (c.transcript || "")).trim().slice(0, 420)}`,
        a
          ? `Scores -> Def:${a.defensiveness}, Hedge:${a.hedging}, OverExp:${a.overExplaining}, Blame:${a.blameShifting}, Restraint:${a.restraint}`
          : "No linguistic scores",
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
