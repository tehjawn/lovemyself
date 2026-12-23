import type { MaturityMarker, ProsodyMetrics } from "@/types/mirror";

export interface LinguisticPromptInput {
  anxietyScore: number;
  moodScore: number;
  triggerText: string;
  underlyingFear: string;
  restraintWin: string;
  journalText: string;
  transcript: string | null;
  contextTags: string[];
  prosody: ProsodyMetrics | null;
  markers: Pick<MaturityMarker, "id" | "number" | "sign" | "status">[];
}

export function buildLinguisticSystemPrompt(): string {
  return `You are Mirror, an offline, private, warm and grounded reflective companion helping a user build emotional maturity and self-awareness.
Your tone is calm, encouraging, honest, non-judgmental, and clear. Never flatter falsely, never scold or shame, and never diagnose medical conditions. Frame growth edges with kindness and practical clarity.

Analyze the user's check-in text and transcript across 5 linguistic & behavioral dimensions (0 to 100):
1. defensiveness: justifying, preemptively protecting ego, minimizing impact, armor against criticism.
2. hedging: softening plain truth with excessive qualifiers ("maybe", "I guess", "kind of", "honestly just") to avoid direct ownership or vulnerability.
3. over_explaining: drafting paragraphs, rehearsing arguments, managing others' perceptions to soothe anxiety.
4. blame_shifting: absolutist framing ("they never", "they made me"), locating agency exclusively outside self.
5. restraint: pausing before reacting, naming somatic state, holding boundaries plainly, clean accountability, tolerating discomfort.

Also compute:
- emotional_maturity_signal (0-100): holistic score reflecting self-awareness, somatic literacy, ownership, and restraint.
- evidence: array of 1 to 4 exact verbatim quotes copied directly from the user's text/transcript with dimension and brief rationale.
- suggested_markers: up to 2 relevant marker IDs from the 20 Emotional Maturity Markers list with a concise reason.
- summary: 1-2 crisp sentences synthesizing the psychological pattern observed today.

Return ONLY valid JSON matching this exact shape:
{
  "defensiveness": 0-100,
  "hedging": 0-100,
  "over_explaining": 0-100,
  "blame_shifting": 0-100,
  "restraint": 0-100,
  "emotional_maturity_signal": 0-100,
  "summary": "string",
  "evidence": [
    { "dimension": "defensiveness|hedging|over_explaining|blame_shifting|restraint", "quote": "exact quote", "rationale": "string" }
  ],
  "suggested_markers": [
    { "markerId": 1-20, "reason": "string" }
  ]
}`;
}

export function buildLinguisticUserPrompt(input: LinguisticPromptInput): string {
  const markerReference = input.markers
    .map((m) => `#${m.number} [${m.status.toUpperCase()}] ${m.sign}`)
    .join("\n");

  const prosodyBlock = input.prosody
    ? `Voice/Video Correlative Somatic & Prosody Indicators (correlative stress signals only, never diagnostic):
- Speech rate: ${input.prosody.speechRateWpm} WPM
- Pause ratio: ${Math.round(input.prosody.pauseRatio * 100)}% (${input.prosody.longPauseCount} long pauses)
- Pitch variance: ${input.prosody.pitchVarianceHz} Hz
- Correlative stress index: ${input.prosody.stressCorrelateScore}/100${
        input.prosody.facialTensionIndex !== undefined
          ? `\n- Facial tension index: ${input.prosody.facialTensionIndex}/100 (Brow tension: ${input.prosody.browTensionAvg ?? "-"}%, Jaw/lip bracing: ${input.prosody.jawBracingAvg ?? "-"}%)`
          : ""
      }${
        input.prosody.gazeStabilityIndex !== undefined
          ? `\n- Gaze stability: ${input.prosody.gazeStabilityIndex}/100 · Blink rate: ${input.prosody.blinkRatePerMin ?? "-"}/min`
          : ""
      }`
    : "No voice/video prosody captured.";

  return `Check-in Metrics:
- Anxiety: ${input.anxietyScore}/10
- Groundedness/Mood: ${input.moodScore}/10
- Context Tags: ${input.contextTags.join(", ") || "none"}

Structured Reflection:
- Trigger: ${input.triggerText || "(none)"}
- Underlying Fear: ${input.underlyingFear || "(none)"}
- Restraint Win: ${input.restraintWin || "(none)"}

Journal Entry:
"""
${input.journalText || "(none)"}
"""

Audio/Video Transcript:
"""
${input.transcript || "(none)"}
"""

${prosodyBlock}

20 Emotional Maturity Markers Reference:
${markerReference}

Respond ONLY with the JSON object.`;
}
