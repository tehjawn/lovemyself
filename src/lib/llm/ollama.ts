import { z } from "zod";
import { getLocalSettings, isLocalhostUrl } from "@/lib/settings";
import {
  buildLinguisticSystemPrompt,
  buildLinguisticUserPrompt,
  type LinguisticPromptInput,
} from "@/lib/prompts/linguisticAnalysis";
import {
  buildPatternReviewSystemPrompt,
  buildPatternReviewUserPrompt,
  type PatternReviewPromptInput,
} from "@/lib/prompts/patternReview";
import type {
  LinguisticEvidence,
  ReviewBlindSpot,
  ReviewProgressMarker,
  ReviewSkillRep,
  SuggestedMarkerLink,
} from "@/types/mirror";

export interface OllamaHealth {
  reachable: boolean;
  baseUrl: string;
  configuredModel: string;
  availableModels: string[];
  modelInstalled: boolean;
  error?: string;
}

export async function checkOllamaHealth(): Promise<OllamaHealth> {
  const settings = getLocalSettings();
  if (!isLocalhostUrl(settings.ollamaBaseUrl)) {
    return {
      reachable: false,
      baseUrl: settings.ollamaBaseUrl,
      configuredModel: settings.ollamaModel,
      availableModels: [],
      modelInstalled: false,
      error: "Non-localhost URL blocked by offline policy",
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
    const res = await fetch(`${settings.ollamaBaseUrl}/api/tags`, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        reachable: false,
        baseUrl: settings.ollamaBaseUrl,
        configuredModel: settings.ollamaModel,
        availableModels: [],
        modelInstalled: false,
        error: `HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as { models?: { name: string }[] };
    const models = (data.models || []).map((m) => m.name);
    const modelInstalled = models.some(
      (m) =>
        m === settings.ollamaModel ||
        m.startsWith(`${settings.ollamaModel}:`) ||
        settings.ollamaModel.startsWith(`${m}:`)
    );

    return {
      reachable: true,
      baseUrl: settings.ollamaBaseUrl,
      configuredModel: settings.ollamaModel,
      availableModels: models,
      modelInstalled,
    };
  } catch (err) {
    return {
      reachable: false,
      baseUrl: settings.ollamaBaseUrl,
      configuredModel: settings.ollamaModel,
      availableModels: [],
      modelInstalled: false,
      error: err instanceof Error ? err.message : "Ollama not running locally",
    };
  }
}

const LinguisticResponseSchema = z.object({
  defensiveness: z.number().min(0).max(100),
  hedging: z.number().min(0).max(100),
  over_explaining: z.number().min(0).max(100),
  blame_shifting: z.number().min(0).max(100),
  restraint: z.number().min(0).max(100),
  emotional_maturity_signal: z.number().min(0).max(100),
  summary: z.string().default(""),
  evidence: z
    .array(
      z.object({
        dimension: z.enum([
          "defensiveness",
          "hedging",
          "over_explaining",
          "blame_shifting",
          "restraint",
        ]),
        quote: z.string(),
        rationale: z.string(),
      })
    )
    .default([]),
  suggested_markers: z
    .array(
      z.object({
        markerId: z.number().int().min(1).max(20),
        reason: z.string(),
      })
    )
    .default([]),
});

export interface LinguisticAnalysisResult {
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
  rawResponse?: string;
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

/**
 * Deterministic 100% offline local linguistic analyzer used as an immediate
 * fallback when Ollama is not running yet. Transparently labeled "local-heuristic".
 */
export function analyzeLocallyHeuristic(
  input: LinguisticPromptInput
): LinguisticAnalysisResult {
  const corpus = [
    input.triggerText,
    input.underlyingFear,
    input.restraintWin,
    input.journalText,
    input.transcript || "",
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
      /\b(paused|stepped back|waited|breathed|walk|plainly|owned|apologized|thanked|put phone|did not send|didn't send|boundary|calm|sober|rested|slowed the pace)\b/i,
  };

  const countMatches = (re: RegExp) => {
    const g = new RegExp(re.source, "gi");
    return (corpus.match(g) || []).length;
  };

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
  const emotionalMaturitySignal = clamp(
    restraint * 0.62 + (100 - reactivityAvg) * 0.38
  );

  const evidence: LinguisticEvidence[] = [];
  const addQuote = (
    dimension: LinguisticEvidence["dimension"],
    re: RegExp,
    rationale: string
  ) => {
    const quote = extractSentenceWithMatch(corpus, re);
    if (quote) {
      evidence.push({ dimension, quote, rationale });
    }
  };

  if (restHits > 0 || input.restraintWin.trim()) {
    const q =
      extractSentenceWithMatch(corpus, patterns.restraint) ||
      input.restraintWin.trim().slice(0, 150);
    if (q) {
      evidence.push({
        dimension: "restraint",
        quote: q,
        rationale: "Deliberate pause, somatic awareness, or plain boundary holding.",
      });
    }
  }
  if (overHits > 0) {
    addQuote(
      "over_explaining",
      patterns.overExplaining,
      "Impulse to clarify or over-manage how another person perceives your intent."
    );
  }
  if (hedgeHits > 0) {
    addQuote(
      "hedging",
      patterns.hedging,
      "Softening qualifiers diluting a plain statement of need or feeling."
    );
  }
  if (defHits > 0) {
    addQuote(
      "defensiveness",
      patterns.defensiveness,
      "Protective justification or self-shielding language detected."
    );
  }
  if (blameHits > 0) {
    addQuote(
      "blame_shifting",
      patterns.blameShifting,
      "Absolutist or externalized framing under emotional activation."
    );
  }

  // Heuristic marker suggestions
  const suggestedMarkers: SuggestedMarkerLink[] = [];
  if (lower.includes("text") || lower.includes("pause") || input.anxietyScore >= 7) {
    suggestedMarkers.push({
      markerId: 18,
      reason: "Zooming out and pausing before reacting or texting.",
    });
  }
  if (hedgeHits > 0 || lower.includes("guess") || lower.includes("mind-read")) {
    suggestedMarkers.push({
      markerId: 2,
      reason: "Replacing guesswork or hedging with plain words.",
    });
  }
  if (lower.includes("perfect") || lower.includes("criticism") || lower.includes("feedback")) {
    suggestedMarkers.push({
      markerId: 8,
      reason: "Noticing hypervigilance or perfectionistic pressure.",
    });
  }
  if (suggestedMarkers.length === 0) {
    suggestedMarkers.push({
      markerId: 19,
      reason: "Tracking how internal patterns and past conditioning color reactions.",
    });
  }

  const summary =
    restraint >= 75
      ? "Strong somatic regulation and restraint signal; reactive impulses were noticed and interrupted cleanly."
      : defensiveness >= 50 || overExplaining >= 55
        ? "Elevated protective or clarifying language under activation; slowing down to plain, two-sentence expression can lower friction."
        : "Balanced reflective tone with clear awareness of triggers and underlying emotional needs.";

  return {
    engine: "local-heuristic",
    defensiveness,
    hedging,
    overExplaining,
    blameShifting,
    restraint,
    emotionalMaturitySignal,
    evidence: evidence.slice(0, 4),
    summary,
    suggestedMarkers: suggestedMarkers.slice(0, 2),
  };
}

export async function analyzeCheckInLinguistics(
  input: LinguisticPromptInput
): Promise<LinguisticAnalysisResult> {
  const settings = getLocalSettings();
  const health = await checkOllamaHealth();

  if (!health.reachable || !health.modelInstalled) {
    return analyzeLocallyHeuristic(input);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 75000);
    const res = await fetch(`${settings.ollamaBaseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: settings.ollamaModel,
        system: buildLinguisticSystemPrompt(),
        prompt: buildLinguisticUserPrompt(input),
        format: "json",
        stream: false,
        keep_alive: "15m",
        options: { temperature: 0.2, num_ctx: 4096 },
      }),
    });
    clearTimeout(timer);

    if (!res.ok) {
      return analyzeLocallyHeuristic(input);
    }

    const body = (await res.json()) as { response?: string };
    const raw = body.response || "";
    const parsedJson = JSON.parse(raw);
    const parsed = LinguisticResponseSchema.parse(parsedJson);

    return {
      engine: `ollama:${settings.ollamaModel}`,
      defensiveness: Math.round(parsed.defensiveness),
      hedging: Math.round(parsed.hedging),
      overExplaining: Math.round(parsed.over_explaining),
      blameShifting: Math.round(parsed.blame_shifting),
      restraint: Math.round(parsed.restraint),
      emotionalMaturitySignal: Math.round(parsed.emotional_maturity_signal),
      evidence: parsed.evidence,
      summary: parsed.summary,
      suggestedMarkers: parsed.suggested_markers,
      rawResponse: raw,
    };
  } catch {
    return analyzeLocallyHeuristic(input);
  }
}

const PatternReviewResponseSchema = z.object({
  headline: z.string(),
  blindSpots: z
    .array(
      z.object({
        title: z.string(),
        detail: z.string(),
        evidenceQuote: z.string().optional(),
      })
    )
    .default([]),
  progressMarkers: z
    .array(
      z.object({
        title: z.string(),
        detail: z.string(),
        markerId: z.number().int().min(1).max(20).optional(),
      })
    )
    .default([]),
  skillReps: z
    .array(
      z.object({
        title: z.string(),
        protocol: z.string(),
        targetMarkerId: z.number().int().min(1).max(20).optional(),
      })
    )
    .default([]),
  biometricInsight: z.string().default(""),
  markdownReport: z.string().default(""),
});

export interface PatternReviewGenerationResult {
  engine: string;
  headline: string;
  blindSpots: ReviewBlindSpot[];
  progressMarkers: ReviewProgressMarker[];
  skillReps: ReviewSkillRep[];
  biometricInsight: string;
  markdownReport: string;
}

export function generatePatternReviewLocally(
  input: PatternReviewPromptInput
): PatternReviewGenerationResult {
  const { checkIns, biometrics, markers } = input;
  const count = checkIns.length;

  if (count === 0) {
    return {
      engine: "local-heuristic",
      headline: "No check-ins logged in this window yet - capture a few daily logs to reveal longitudinal patterns.",
      blindSpots: [],
      progressMarkers: [],
      skillReps: [
        {
          title: "Start With 30-Second Daily Check-Ins",
          protocol: "Log anxiety (1-10), one somatic tension spot, and one restraint win each evening.",
          targetMarkerId: 19,
        },
      ],
      biometricInsight: "Import Oura Ring CSV/JSON data to correlate sleep and HRV with daily reactivity.",
      markdownReport: "# Mirror Pattern Review\n\nNo check-ins recorded for this period yet.",
    };
  }

  const avg = (nums: number[]) =>
    nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : 0;

  const avgAnxiety = Number(
    (checkIns.reduce((s, c) => s + c.anxietyScore, 0) / count).toFixed(1)
  );
  const scored = checkIns.filter((c) => c.analysis);
  const avgRestraint = avg(scored.map((c) => c.analysis!.restraint));
  const avgOverExp = avg(scored.map((c) => c.analysis!.overExplaining));
  const avgDef = avg(scored.map((c) => c.analysis!.defensiveness));
  const avgHedge = avg(scored.map((c) => c.analysis!.hedging));

  // Find highest-anxiety entry & highest-restraint entry
  const sortedByAnxiety = [...checkIns].sort((a, b) => b.anxietyScore - a.anxietyScore);
  const peakEntry = sortedByAnxiety[0];
  const calmEntry = sortedByAnxiety[sortedByAnxiety.length - 1];

  // Biometric correlation
  const bioByDate = new Map(biometrics.map((b) => [b.date, b]));
  const paired = checkIns
    .map((c) => ({ c, b: bioByDate.get(c.entryDate) }))
    .filter((p) => p.b && p.b.sleepScore != null);

  let biometricInsight =
    "Import more Oura Ring daily records to unlock sleep-vs-reactivity correlation insights.";
  if (paired.length >= 2) {
    const lowSleep = paired.filter((p) => (p.b!.sleepScore ?? 100) < 72);
    const highSleep = paired.filter((p) => (p.b!.sleepScore ?? 0) >= 72);
    if (lowSleep.length && highSleep.length) {
      const lowAnx = (
        lowSleep.reduce((s, p) => s + p.c.anxietyScore, 0) / lowSleep.length
      ).toFixed(1);
      const highAnx = (
        highSleep.reduce((s, p) => s + p.c.anxietyScore, 0) / highSleep.length
      ).toFixed(1);
      biometricInsight = `On days with Oura Sleep Score < 72, average anxiety was ${lowAnx}/10 compared to ${highAnx}/10 on well-rested days (>= 72).`;
    } else {
      const avgHrv = avg(paired.map((p) => p.b!.hrvMs || 0).filter(Boolean));
      biometricInsight = `Across ${paired.length} matched biometric days, average HRV was ${avgHrv} ms alongside an average anxiety of ${avgAnxiety}/10.`;
    }
  }

  const focusMarkers = markers.filter((m) => m.status === "focus");
  const primaryFocus = focusMarkers[0];

  const blindSpots: ReviewBlindSpot[] = [
    {
      title:
        avgOverExp >= avgDef && avgOverExp >= avgHedge
          ? `Over-Explaining Surge (avg ${avgOverExp}/100)`
          : avgHedge >= avgDef
            ? `Softening & Hedging Plain Truth (avg ${avgHedge}/100)`
            : `Protective Defensiveness Under Stress (avg ${avgDef}/100)`,
      detail: `Peak reactivity surfaced around "${peakEntry.triggerText || "interpersonal uncertainty"}" (Anxiety ${peakEntry.anxietyScore}/10).`,
      evidenceQuote:
        peakEntry.analysis?.evidence.find((e) => e.dimension !== "restraint")?.quote ||
        peakEntry.journalText.slice(0, 130),
    },
  ];

  const tagCounts = new Map<string, number>();
  for (const c of checkIns) {
    if (c.anxietyScore >= 6) {
      for (const t of c.contextTags) {
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
    }
  }
  const topHighAnxTag = [...tagCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topHighAnxTag) {
    blindSpots.push({
      title: `Recurring Amplifier: ${topHighAnxTag[0].replace(/_/g, " ")}`,
      detail: `Appeared in ${topHighAnxTag[1]} high-anxiety check-in(s) (>= 6/10). Treat this tag as an early warning flag to slow down decisions.`,
    });
  }

  const progressMarkers: ReviewProgressMarker[] = [
    {
      title: `Consistent Restraint Signal (avg ${avgRestraint}/100)`,
      detail:
        calmEntry.restraintWin ||
        "Logged explicit pauses between emotional impulse and behavioral action.",
      markerId: calmEntry.linkedMarkerIds[0] || 18,
    },
    {
      title: `${markers.filter((m) => m.status === "strong").length} Strong & ${markers.filter((m) => m.status === "building").length} Building Maturity Markers`,
      detail: `Active daily reflection across ${count} check-in(s) with average groundedness ${(checkIns.reduce((s, c) => s + c.moodScore, 0) / count).toFixed(1)}/10.`,
      markerId: 19,
    },
  ];

  const skillReps: ReviewSkillRep[] = [
    {
      title: primaryFocus
        ? `Daily Rep for #${primaryFocus.number}: ${primaryFocus.sign}`
        : "Two-Sentence Plain Expression",
      protocol: primaryFocus
        ? `Practice "${primaryFocus.takeaway}" once daily before sending any emotionally charged message.`
        : "Cap anxious clarifications to two plain sentences, then wait 60 minutes.",
      targetMarkerId: primaryFocus?.id || 2,
    },
    {
      title: "Somatic Pause Before Texting",
      protocol:
        "When jaw, chest, or stomach tension hits intensity 2+, step away from screens for 15 minutes before responding.",
      targetMarkerId: 18,
    },
    {
      title: "Physiological Floor Check",
      protocol:
        "Before tough conversations, run the #6 checklist: sober, rested, fed, and calm. If any fails, schedule for tomorrow morning.",
      targetMarkerId: 6,
    },
  ];

  const headline = `Across ${count} check-ins, Restraint averaged ${avgRestraint}/100 while Anxiety averaged ${avgAnxiety}/10.`;
  const markdownReport = [
    `# LoveMyself ${input.periodType.toUpperCase()} Pattern Review (${input.startDate} to ${input.endDate})`,
    "",
    `**Headline:** ${headline}`,
    "",
    `## Blind Spots`,
    ...blindSpots.map((b) => `- **${b.title}:** ${b.detail}${b.evidenceQuote ? ` _"${b.evidenceQuote}"_` : ""}`),
    "",
    `## Progress Markers`,
    ...progressMarkers.map((p) => `- **${p.title}:** ${p.detail}`),
    "",
    `## Skill-Building Reps`,
    ...skillReps.map((r) => `- **${r.title}:** ${r.protocol}`),
    "",
    `## Biometric Correlation`,
    biometricInsight,
  ].join("\n");

  return {
    engine: "local-heuristic",
    headline,
    blindSpots,
    progressMarkers,
    skillReps,
    biometricInsight,
    markdownReport,
  };
}

export async function generatePatternReview(
  input: PatternReviewPromptInput
): Promise<PatternReviewGenerationResult> {
  const settings = getLocalSettings();
  const health = await checkOllamaHealth();

  if (!health.reachable || !health.modelInstalled) {
    return generatePatternReviewLocally(input);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 110000);
    const res = await fetch(`${settings.ollamaBaseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: settings.ollamaModel,
        system: buildPatternReviewSystemPrompt(),
        prompt: buildPatternReviewUserPrompt(input),
        format: "json",
        stream: false,
        keep_alive: "15m",
        options: { temperature: 0.3, num_ctx: 8192 },
      }),
    });
    clearTimeout(timer);

    if (!res.ok) {
      return generatePatternReviewLocally(input);
    }

    const body = (await res.json()) as { response?: string };
    const parsed = PatternReviewResponseSchema.parse(JSON.parse(body.response || "{}"));

    return {
      engine: `ollama:${settings.ollamaModel}`,
      headline: parsed.headline,
      blindSpots: parsed.blindSpots,
      progressMarkers: parsed.progressMarkers,
      skillReps: parsed.skillReps,
      biometricInsight: parsed.biometricInsight,
      markdownReport: parsed.markdownReport || `# Mirror Review\n\n${parsed.headline}`,
    };
  } catch {
    return generatePatternReviewLocally(input);
  }
}
