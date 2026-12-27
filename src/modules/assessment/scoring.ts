import { ASSESSMENT_DIMENSIONS, ASSESSMENT_QUESTIONS } from "./questions";
import { evaluateClinicalFrameworks } from "./frameworks";
import type {
  AssessmentArchetype,
  AssessmentAttempt,
  AssessmentEvaluation,
  DetectedPattern,
  DimensionId,
  DimensionScore,
  HighlightedAnswerInsight,
  LikertValue,
  PlaybookScript,
} from "./types";

const FRICTION_PATTERNS: Record<
  DimensionId,
  { title: string; description: string }
> = {
  ownership: {
    title: "Carrying Stress Outward",
    description:
      "When stress piles up, it's easy for tension to spill onto people nearby - a brief pause helps you separate your mood from the moment.",
  },
  autonomy: {
    title: "Reading Space as Distance",
    description:
      "Slow replies or solo evenings can quietly stir up worry, making it harder to stay settled in your own rhythm.",
  },
  deescalation: {
    title: "Moving Fast Under Heat",
    description:
      "Once emotions rise quickly, calling a calm, time-boxed pause feels harder right when it helps most.",
  },
  non_reactive: {
    title: "Rehearsing a Defense",
    description:
      "Neutral comments can land sharper than intended, pulling your mind into explaining yourself before you've had space to listen.",
  },
  direct_expression: {
    title: "Holding Hurt Quietly",
    description:
      "When something stings, going quiet feels safer in the moment - even though plain, gentle words bring relief much faster.",
  },
  repair: {
    title: "Waiting Out the Distance",
    description:
      "After a rough moment, tenderness or pride can make it feel risky to reach out first, even when you want warmth back.",
  },
};

const PLAYBOOK_BY_DIMENSION: Record<DimensionId, Omit<PlaybookScript, "id" | "dimension" | "dimensionLabel">[]> = {
  ownership: [
    {
      situation: "When you're already carrying stress",
      script:
        '"I\'m feeling irritable tonight. That\'s mine to settle - I don\'t want to put it on you."',
      whyItWorks: "Separates your internal weather from the people around you in one calm sentence.",
    },
    {
      situation: "Offering a clean apology without 'but'",
      script:
        '"I see how my tone landed harshly earlier. I\'m sorry for snapping - I want to handle that calmer next time."',
      whyItWorks: "Owning your part without excuses immediately restores safety and trust.",
    },
  ],
  autonomy: [
    {
      situation: "When space or slow replies stir worry",
      script:
        '"Enjoy your night - I\'m going to spend the evening on my own project and catch up with you tomorrow."',
      whyItWorks: "Builds self-trust and treats personal space as healthy rather than threatening.",
    },
    {
      situation: "Protecting your own grounding routines",
      script:
        '"I love seeing you, and I want to keep my Thursday class on the calendar so I stay grounded."',
      whyItWorks: "Keeps your own rhythm steady while affirming genuine warmth.",
    },
  ],
  deescalation: [
    {
      situation: "When a conversation starts heating up",
      script:
        '"I care about this, and I\'m getting too heated to say it well. Give me 20 minutes to cool down and I\'ll come right back."',
      whyItWorks: "Pairs a clear pause with a promise to return so it feels safe, not abrupt.",
    },
    {
      situation: "Slowing the pace early",
      script:
        '"Hold on - we\'re both speeding up. Can we slow down and take this one point at a time?"',
      whyItWorks: "Gently names the pace without blaming either person.",
    },
  ],
  non_reactive: [
    {
      situation: "Before replying to feedback or a concern",
      script:
        '"Let me make sure I heard you right - you\'re feeling overwhelmed and want more reliability from me. Did I get that?"',
      whyItWorks: "Checking understanding keeps you curious instead of defensive.",
    },
    {
      situation: "When a neutral comment feels sharp",
      script:
        '"My first reflex was to hear criticism there, so let me check - are you just flagging logistics, or is something heavier on your mind?"',
      whyItWorks: "Replaces guessing with calm curiosity right away.",
    },
  ],
  direct_expression: [
    {
      situation: "Naming hurt plainly instead of going silent",
      script:
        '"When that joke landed earlier, I actually felt stung. I\'m saying it plainly now so I don\'t sit on it."',
      whyItWorks: "Trades quiet withdrawal for honest, non-blaming clarity.",
    },
    {
      situation: "Opening a tender topic (boundaries, money, plans)",
      script:
        '"There\'s a topic I usually put off because it feels tender - can we pick a calm time this weekend to talk through it together?"',
      whyItWorks: "Invites honesty when you're both rested and unhurried.",
    },
  ],
  repair: [
    {
      situation: "Reaching out first after tension",
      script:
        '"I hate feeling distant from you. Whenever you\'re ready, let\'s talk through what happened - I care about us."',
      whyItWorks: "Restores warmth and connection before revisiting the details.",
    },
    {
      situation: "Checking in once things feel calm",
      script:
        '"Looking back at yesterday, how did that moment feel on your end? I\'d like to understand what I missed."',
      whyItWorks: "Turns a rough moment into deeper mutual understanding.",
    },
  ],
};

export interface EmotionalMaturityAge {
  years: number;
  display: string;
  band: string;
  tooltip: string;
}

/**
 * Derives a gentle, non-clinical "Emotional Maturity Age" metaphor (18 to 50+)
 * from a 0-100% Self-Check score. Floor is 18 so adults are never compared
 * to children on hard weeks; scales smoothly upward as grounded habits deepen.
 */
export function computeEmotionalMaturityAge(
  overallScore: number
): EmotionalMaturityAge {
  const clamped = Math.max(0, Math.min(100, overallScore));
  const years = Math.round(18 + Math.pow(clamped / 100, 1.3) * 32);
  const display = years >= 50 ? "50+" : `~${years}`;
  const band =
    years >= 46
      ? "Seasoned & grounded"
      : years >= 38
        ? "Steady & self-led"
        : years >= 30
          ? "Growing in clarity"
          : years >= 24
            ? "Finding steadier footing"
            : "Early footing";
  const tooltip = `${band} - a gentle mirror of how grounded your recent Deep Reflection responses feel (18 to 50+ scale). Not a clinical measure or fixed trait; it shifts naturally as your habits deepen.`;
  return { years, display, band, tooltip };
}

function deriveArchetype(
  overallScore: number,
  lowest: DimensionScore,
  secondLowest: DimensionScore
): AssessmentArchetype {
  if (overallScore >= 82) {
    return {
      name: "Calm Connector",
      tagline: "Grounded and present - you bring clarity, warmth, and steady repair to hard moments.",
      tone: "emerald",
    };
  }
  if (overallScore >= 68) {
    return {
      name: "Self-Aware Responder",
      tagline: `Steady foundation - nurturing your ${lowest.shortLabel.toLowerCase()} will bring even more ease.`,
      tone: "emerald",
    };
  }
  const lowSet = new Set<DimensionId>([lowest.dimension, secondLowest.dimension]);
  if (lowSet.has("direct_expression") && lowSet.has("repair")) {
    return {
      name: "Thoughtful Peacekeeper",
      tagline: "Protects harmony by stepping back - gentle honesty and earlier check-ins bring even more closeness.",
      tone: "amber",
    };
  }
  if (lowSet.has("non_reactive") && (lowSet.has("deescalation") || lowSet.has("ownership"))) {
    return {
      name: "Careful Defender",
      tagline: "Quick to brace when things feel sharp - a brief breath before answering softens the whole room.",
      tone: "amber",
    };
  }
  if (lowSet.has("autonomy")) {
    return {
      name: "Deeply Attuned",
      tagline: "Highly responsive to connection - anchoring in your own calm makes closeness feel lighter.",
      tone: "amber",
    };
  }
  if (lowSet.has("non_reactive") || lowSet.has("repair")) {
    return {
      name: "Guarded Protector",
      tagline: "Careful under tension - small moments of openness and early repair build lasting trust.",
      tone: "rose",
    };
  }
  return {
    name: "Growing Anchor",
    tagline: `Building solid habits - small reps in ${lowest.shortLabel.toLowerCase()} and ${secondLowest.shortLabel.toLowerCase()} will compound quickly.`,
    tone: "zinc",
  };
}

/**
 * Evaluates all assessment answers (30 items = 5 per dimension; also supports legacy 24-item attempts):
 * - Reverse-scored items invert via (6 - value)
 * - Dimension sum normalizes dynamically to 0..100 via ((sum - N) / (4 * N)) * 100
 *   (for 5 items per dimension: range 5..25 in crisp 5% increments)
 * - Overall score = mean of the 6 dimension percentages
 */
export function evaluateAssessment(
  answers: Record<number, LikertValue>
): AssessmentEvaluation {
  const questionById = new Map(ASSESSMENT_QUESTIONS.map((q) => [q.id, q]));

  const dimensions: DimensionScore[] = ASSESSMENT_DIMENSIONS.map((dim) => {
    const answeredIds = dim.questionIds.filter((qId) => answers[qId] !== undefined);
    const activeIds = answeredIds.length > 0 ? answeredIds : dim.questionIds;

    const rawSum = activeIds.reduce((sum, qId) => {
      const q = questionById.get(qId)!;
      const val = answers[qId] ?? 3;
      const scored = q.reverse ? 6 - val : val;
      return sum + scored;
    }, 0);

    const minSum = activeIds.length;
    const maxSpan = activeIds.length * 4;
    const percent = Math.round(((rawSum - minSum) / maxSpan) * 100);
    return {
      dimension: dim.id,
      label: dim.label,
      shortLabel: dim.shortLabel,
      rawSum,
      percent,
    };
  });

  const overallScore = Math.round(
    dimensions.reduce((sum, d) => sum + d.percent, 0) / dimensions.length
  );

  // Sort ascending to isolate the 2 lowest-scoring dimensions & highest strength
  const sortedAsc = [...dimensions].sort((a, b) => a.percent - b.percent);
  const lowest: [DimensionScore, DimensionScore] = [sortedAsc[0], sortedAsc[1]];
  const highestDimension = sortedAsc[sortedAsc.length - 1];

  const archetype = deriveArchetype(overallScore, lowest[0], lowest[1]);
  const frameworks = evaluateClinicalFrameworks(dimensions);
  const focusHeadline = `${lowest[0].shortLabel} & ${lowest[1].shortLabel}`;

  // Surface 4 concise recurring patterns (top 2 lowest + 2 next or contrast splits)
  const patterns: DetectedPattern[] = sortedAsc.slice(0, 4).map((dim) => ({
    id: `pattern-${dim.dimension}`,
    title: FRICTION_PATTERNS[dim.dimension].title,
    dimension: dim.dimension,
    dimensionLabel: dim.shortLabel,
    score: dim.percent,
    description: FRICTION_PATTERNS[dim.dimension].description,
  }));

  // 4 targeted scripts (2 for lowest + 2 for second lowest) for a balanced 2x2 Actionable Playbook
  const firstScripts = PLAYBOOK_BY_DIMENSION[lowest[0].dimension];
  const secondScripts = PLAYBOOK_BY_DIMENSION[lowest[1].dimension];

  const playbook: PlaybookScript[] = [
    {
      id: `${lowest[0].dimension}-1`,
      dimension: lowest[0].dimension,
      dimensionLabel: lowest[0].shortLabel,
      ...firstScripts[0],
    },
    {
      id: `${lowest[1].dimension}-1`,
      dimension: lowest[1].dimension,
      dimensionLabel: lowest[1].shortLabel,
      ...secondScripts[0],
    },
    {
      id: `${lowest[0].dimension}-2`,
      dimension: lowest[0].dimension,
      dimensionLabel: lowest[0].shortLabel,
      ...firstScripts[1],
    },
    {
      id: `${lowest[1].dimension}-2`,
      dimension: lowest[1].dimension,
      dimensionLabel: lowest[1].shortLabel,
      ...secondScripts[1],
    },
  ];

  // Highlighted Observable Answer Insight (lowest-scoring individual answered item)
  const answeredPool = ASSESSMENT_QUESTIONS.filter((q) => answers[q.id] !== undefined);
  const insightPool = answeredPool.length > 0 ? answeredPool : ASSESSMENT_QUESTIONS;
  let worstQ = insightPool[0];
  let worstEarned = 6;
  for (const q of insightPool) {
    const raw = answers[q.id] ?? 3;
    const earned = q.reverse ? 6 - raw : raw;
    if (earned < worstEarned) {
      worstEarned = earned;
      worstQ = q;
    }
  }
  const worstDimMeta = ASSESSMENT_DIMENSIONS.find((d) => d.id === worstQ.dimension)!;
  const worstScript = PLAYBOOK_BY_DIMENSION[worstQ.dimension][0];
  const highlightedInsight: HighlightedAnswerInsight = {
    questionId: worstQ.id,
    dimensionLabel: worstDimMeta.shortLabel,
    questionText: worstQ.text,
    earnedPoints: worstEarned,
    observation: FRICTION_PATTERNS[worstQ.dimension].description,
    microPractice:
      "The moment tension rises here, pause for 3 full seconds, drop your shoulders, and pick one plain sentence.",
    replacementScript: worstScript.script,
  };

  return {
    overallScore,
    focusHeadline,
    dimensions,
    archetype,
    lowestDimensions: lowest,
    highestDimension,
    frameworks,
    patterns,
    playbook,
    highlightedInsight,
  };
}

export function formatAssessmentMarkdown(
  attempt: AssessmentAttempt,
  evaluation: AssessmentEvaluation,
  previous?: AssessmentAttempt | null
): string {
  const date = attempt.createdAt.slice(0, 10);
  const overallDelta = previous
    ? attempt.overallScore - previous.overallScore
    : null;
  const deltaFmt = (d: number | null) =>
    d === null ? "" : d > 0 ? ` (+${d}%)` : d < 0 ? ` (${d}%)` : " (0%)";

  const lines = [
    `# Emotional Maturity Check-In - ${date}`,
    "",
    `**Overall Score:** ${evaluation.overallScore}%${deltaFmt(overallDelta)}  `,
    `**Archetype:** ${evaluation.archetype.name} - _${evaluation.archetype.tagline}_`,
    "",
    "## 6 Dimension Scores",
    ...evaluation.dimensions.map((d) => {
      const prevScore = previous ? previous.dimensionScores[d.dimension] : null;
      const delta = prevScore !== null && prevScore !== undefined ? d.percent - prevScore : null;
      return `- **${d.label}:** ${d.percent}%${deltaFmt(delta)}`;
    }),
    "",
    "## Habits to Notice",
    ...evaluation.patterns.map(
      (p) => `- **${p.title}** (${p.dimensionLabel} · ${p.score}%): ${p.description}`
    ),
    "",
    "## Helpful Scripts",
    ...evaluation.playbook.map(
      (s, idx) =>
        `${idx + 1}. **${s.situation}** _(${s.dimensionLabel})_\n   > ${s.script}\n   _${s.whyItWorks}_`
    ),
    "",
    "_Self-reflection snapshot captured locally in Mirror - not a clinical diagnosis._",
  ];

  return lines.join("\n");
}
