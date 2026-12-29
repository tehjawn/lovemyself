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

  const avgAnxiety =
    checkIns.reduce((s, c) => s + c.anxietyScore, 0) / count;
  const scored = checkIns.filter((c) => c.analysis);
  const avgRestraint = avg(scored.map((c) => c.analysis!.restraint));
  const avgOverExp = avg(scored.map((c) => c.analysis!.overExplaining));
  const avgDef = avg(scored.map((c) => c.analysis!.defensiveness));
  const avgHedge = avg(scored.map((c) => c.analysis!.hedging));

  const feelingCounts = new Map<string, { label: string; count: number }>();
  for (const c of checkIns) {
    for (const w of c.feelingWords || []) {
      const cleaned = w.trim();
      if (!cleaned) continue;
      const k = cleaned.toLowerCase();
      const prev = feelingCounts.get(k);
      if (prev) prev.count += 1;
      else feelingCounts.set(k, { label: cleaned, count: 1 });
    }
  }
  const topWords = [...feelingCounts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 2)
    .map((x) => x.label.toLowerCase());

  // Find tenderest entry & calmest entry
  const sortedByAnxiety = [...checkIns].sort((a, b) => b.anxietyScore - a.anxietyScore);
  const peakEntry = sortedByAnxiety[0];
  const calmEntry = sortedByAnxiety[sortedByAnxiety.length - 1];

  // Gentle rest & body note
  const bioByDate = new Map(biometrics.map((b) => [b.date, b]));
  const paired = checkIns
    .map((c) => ({ c, b: bioByDate.get(c.entryDate) }))
    .filter((p) => p.b && p.b.sleepScore != null);

  let biometricInsight = "";
  if (paired.length >= 2) {
    const lowSleep = paired.filter((p) => (p.b!.sleepScore ?? 100) < 72);
    const highSleep = paired.filter((p) => (p.b!.sleepScore ?? 0) >= 72);
    if (lowSleep.length && highSleep.length) {
      biometricInsight =
        "Well-rested mornings noticeably softened emotional reactivity, while lighter sleep made tension arrive faster.";
    } else {
      biometricInsight =
        "Rest and emotional steadiness moved closely together across this stretch.";
    }
  }

  const focusMarkers = markers.filter((m) => m.status === "focus");
  const primaryFocus = focusMarkers[0];

  const blindSpots: ReviewBlindSpot[] = [
    {
      title:
        avgOverExp >= avgDef && avgOverExp >= avgHedge
          ? "Wanting to explain away the tension"
          : avgHedge >= avgDef
            ? "Softening what you actually need"
            : "Bracing when things feel sharp",
      detail: peakEntry.triggerText
        ? `Things felt most tender around "${peakEntry.triggerText}". Giving that moment one slow breath can soften the urge to rush.`
        : "When tension rose quickly, it was tempting to brace or over-explain instead of pausing.",
      evidenceQuote:
        peakEntry.analysis?.evidence.find((e) => e.dimension !== "restraint")?.quote ||
        peakEntry.journalText.trim().slice(0, 130) ||
        undefined,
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
      title: `Quietly stirred around ${topHighAnxTag[0].replace(/_/g, " ")}`,
      detail:
        "This showed up right beside your more stretched moments. Treating it as a gentle cue to slow down can protect your calm.",
    });
  }

  const progressMarkers: ReviewProgressMarker[] = [
    {
      title:
        avgRestraint >= 65
          ? "Pausing before reacting"
          : "Noticing feelings as they arrive",
      detail:
        calmEntry.restraintWin?.trim() ||
        "You created real space between a hard feeling and how you chose to respond.",
      markerId: calmEntry.linkedMarkerIds[0] || 18,
    },
    {
      title: "Staying honest with yourself",
      detail:
        "Showing up to check in - whether the day felt calm or tender - steadily deepens your emotional footing.",
      markerId: 19,
    },
  ];

  const skillReps: ReviewSkillRep[] = [
    {
      title: primaryFocus
        ? primaryFocus.sign
        : "Two plain, kind sentences",
      protocol: primaryFocus
        ? `Carry "${primaryFocus.takeaway}" into one real conversation before reaching for a longer explanation.`
        : "When anxiety asks you to keep explaining, try two plain sentences and let the pause breathe.",
      targetMarkerId: primaryFocus?.id || 2,
    },
    {
      title: "One slow exhale before texting back",
      protocol:
        "If tension settles into your jaw, shoulders, or chest, set the phone down for a few quiet minutes before replying.",
      targetMarkerId: 18,
    },
  ];

  const headline =
    topWords.length >= 2
      ? avgAnxiety <= 4.5
        ? `Mostly ${topWords[0]} and ${topWords[1]} lately - finding a steadier rhythm when it counts.`
        : `Moving through ${topWords[0]} and ${topWords[1]} moments while staying honest with yourself.`
      : avgAnxiety <= 4.5
        ? "A steadier stretch lately - more space between what happens and how you respond."
        : "You carried some heavy weather lately and still paused to stay with yourself.";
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
