import type { DimensionId, DimensionScore } from "./types";

export type FrameworkIconKey =
  | "gottman"
  | "attachment"
  | "bowen"
  | "nvc"
  | "dbt"
  | "act"
  | "eft"
  | "cbt"
  | "polyvagal"
  | "karpman"
  | "mbt"
  | "self_compassion"
  | "ta"
  | "ifs";

export interface ClinicalFrameworkReading {
  id: FrameworkIconKey;
  name: string;
  signal: string;
  tooltip: string;
  status: "strong" | "moderate" | "growth";
  primaryDimension: DimensionId;
}

interface FrameworkDef {
  id: FrameworkIconKey;
  name: string;
  tooltip: string;
  primary: DimensionId;
  secondary?: DimensionId;
  strong: string;
  moderate: string;
  growth: string;
}

/**
 * The 14 Clinical Frameworks Matrix with concise plain-English tooltips
 * explaining what each psychological lens looks at.
 */
const FRAMEWORK_DEFS: FrameworkDef[] = [
  {
    id: "gottman",
    name: "Gottman Method",
    tooltip:
      "Research-backed relationship model tracking the 'Four Horsemen' (criticism, contempt, defensiveness, stonewalling) and repair bids.",
    primary: "non_reactive",
    secondary: "repair",
    strong: "Low Defensiveness & Quick Repair",
    moderate: "Warm Tone, Soften Defensiveness",
    growth: "Watch Defensiveness & Pulling Back",
  },
  {
    id: "attachment",
    name: "Attachment Theory",
    tooltip:
      "How safe your nervous system feels with closeness vs. space - secure, anxious (closeness worry), or avoidant (pulling back).",
    primary: "autonomy",
    secondary: "direct_expression",
    strong: "Earned Secure Base",
    moderate: "Sensitive to Distance Cues",
    growth: "Space Can Stir Closeness Worry",
  },
  {
    id: "bowen",
    name: "Bowen Systems",
    tooltip:
      "Self-differentiation: staying emotionally connected to people you love without losing your own calm, values, or identity.",
    primary: "autonomy",
    secondary: "ownership",
    strong: "High Self-Differentiation",
    moderate: "Steady Emotional Balance",
    growth: "Absorbs Others' Stress Easily",
  },
  {
    id: "nvc",
    name: "NVC (Nonviolent)",
    tooltip:
      "Nonviolent Communication: naming an observation, a feeling, a need, and a clear request - without blame or mind-reading.",
    primary: "direct_expression",
    secondary: "non_reactive",
    strong: "Clear Needs & Requests",
    moderate: "Clearer With Simple Requests",
    growth: "Needs Often Stay Unspoken",
  },
  {
    id: "dbt",
    name: "DBT",
    tooltip:
      "Dialectical Behavior Therapy: practical distress-tolerance and pause skills for staying steady through strong emotions.",
    primary: "deescalation",
    strong: "Strong Distress Tolerance",
    moderate: "Steady Pause Habit Forming",
    growth: "Building Early Pause Reflex",
  },
  {
    id: "act",
    name: "ACT",
    tooltip:
      "Acceptance & Commitment Therapy: letting uncomfortable feelings be present without letting them steer your choices.",
    primary: "ownership",
    secondary: "autonomy",
    strong: "High Emotional Willingness",
    moderate: "Growing Discomfort Tolerance",
    growth: "Learning to Sit With Discomfort",
  },
  {
    id: "eft",
    name: "EFT",
    tooltip:
      "Emotionally Focused Therapy: maps recurring pursue/withdraw patterns and builds safe emotional bids to reconnect.",
    primary: "repair",
    secondary: "direct_expression",
    strong: "Accessible & Responsive",
    moderate: "Brief Cool-Off Before Reconnecting",
    growth: "Pulling Back Before Reconnecting",
  },
  {
    id: "cbt",
    name: "CBT",
    tooltip:
      "Cognitive Behavioral Therapy: gently checking automatic assumptions - like mind-reading or assuming neutral remarks are criticism.",
    primary: "non_reactive",
    secondary: "direct_expression",
    strong: "Reality-Checks Assumptions",
    moderate: "Occasional Mind-Reading Habit",
    growth: "Tends to Assume Hidden Critique",
  },
  {
    id: "polyvagal",
    name: "Polyvagal",
    tooltip:
      "Nervous-system states: Ventral Vagal (calm & connected), Sympathetic (fight/flight heat), and Dorsal Vagal (freeze/shut down).",
    primary: "deescalation",
    secondary: "repair",
    strong: "Calm & Socially Anchored",
    moderate: "Alternates Heat & Quiet Shutdown",
    growth: "Quick Stress-Response Shift",
  },
  {
    id: "karpman",
    name: "Karpman Triangle",
    tooltip:
      "Everyday stress roles (feeling helpless, blaming, or over-fixing) people slip into instead of staying grounded and accountable.",
    primary: "ownership",
    secondary: "direct_expression",
    strong: "Grounded, Accountable Stance",
    moderate: "Occasional Stepping Back",
    growth: "Can Slip Into Fixing or Blame",
  },
  {
    id: "mbt",
    name: "Mentalization (MBT)",
    tooltip:
      "Holding both your own inner experience and the other person's perspective in mind at the same time - even when upset.",
    primary: "non_reactive",
    secondary: "ownership",
    strong: "Holds Both Perspectives Clearly",
    moderate: "Curiosity Dips Under Stress",
    growth: "Harder to See Both Sides When Upset",
  },
  {
    id: "self_compassion",
    name: "Self-Compassion",
    tooltip:
      "Owning mistakes cleanly with kindness instead of harsh self-criticism, which makes sincere apologies much easier.",
    primary: "ownership",
    secondary: "repair",
    strong: "Clean, Kind Accountability",
    moderate: "Owns Errors With Some Tension",
    growth: "Self-Criticism Makes Apologies Heavy",
  },
  {
    id: "ta",
    name: "Transactional Analysis",
    tooltip:
      "Everyday communication stances: grounded Adult (calm & direct) vs. guarded or pulled-back reactions.",
    primary: "repair",
    secondary: "deescalation",
    strong: "Grounded Adult Stance",
    moderate: "Quiet Pull-Back After Tension",
    growth: "Shifts Out of Calm Adult Under Heat",
  },
  {
    id: "ifs",
    name: "IFS",
    tooltip:
      "Internal Family Systems: noticing when a protective part (defending or pulling away) steps in for your calm, steady Self.",
    primary: "non_reactive",
    secondary: "deescalation",
    strong: "Self-Led Under Friction",
    moderate: "Protective Reflex Mid-Conflict",
    growth: "Protective Parts Step In Quickly",
  },
];

export function evaluateClinicalFrameworks(
  dimensions: DimensionScore[]
): ClinicalFrameworkReading[] {
  const byId = new Map(dimensions.map((d) => [d.dimension, d.percent]));

  return FRAMEWORK_DEFS.map((def) => {
    const p = byId.get(def.primary) ?? 50;
    const s = def.secondary ? (byId.get(def.secondary) ?? p) : p;
    const score = Math.round(p * 0.68 + s * 0.32);

    const status: "strong" | "moderate" | "growth" =
      score >= 74 ? "strong" : score >= 52 ? "moderate" : "growth";

    return {
      id: def.id,
      name: def.name,
      signal: status === "strong" ? def.strong : status === "moderate" ? def.moderate : def.growth,
      tooltip: def.tooltip,
      status,
      primaryDimension: def.primary,
    };
  });
}

export function getDimensionBand(percent: number): {
  label: "Strong" | "Steady" | "Growing" | "Focus Area";
  colorClass: string;
  barClass: string;
} {
  if (percent >= 75) {
    return {
      label: "Strong",
      colorClass: "text-emerald-400",
      barClass: "bg-emerald-400/80",
    };
  }
  if (percent >= 60) {
    return {
      label: "Steady",
      colorClass: "text-zinc-300",
      barClass: "bg-zinc-300/75",
    };
  }
  if (percent >= 42) {
    return {
      label: "Growing",
      colorClass: "text-amber-300",
      barClass: "bg-amber-400/80",
    };
  }
  return {
    label: "Focus Area",
    colorClass: "text-rose-400",
    barClass: "bg-rose-400/80",
  };
}

export function getDimensionCue(dimension: DimensionId, percent: number): string {
  const strong = percent >= 75;
  const mod = percent >= 55;
  switch (dimension) {
    case "ownership":
      return strong
        ? "High self-responsibility and clean, sincere apologies"
        : mod
          ? "Owns feelings well; watch stress spilling outward"
          : "Stress can spill outward; clean apologies feel heavier right now";
    case "autonomy":
      return strong
        ? "Grounded on your own; space feels safe and restorative"
        : mod
          ? "Solid solo grounding; mild sensitivity to slow replies"
          : "Slow replies or space can stir worry - anchoring routines help";
    case "deescalation":
      return strong
        ? "Calls calm, clear pauses before heat builds"
        : mod
          ? "Usually stays steady; a reliable pause cue helps in tough moments"
          : "Heat builds fast; early, time-boxed pauses will make a big difference";
    case "non_reactive":
      return strong
        ? "Listens with curiosity and checks understanding first"
        : mod
          ? "Mostly steady; occasional instinct to defend first"
          : "Easy to hear hidden criticism - pausing to clarify helps soften tension";
    case "direct_expression":
      return strong
        ? "Names needs and tender feelings plainly without blame"
        : mod
          ? "Clear on everyday topics; a little quieter on tender ones"
          : "Tends to hold hurt quietly - small, plain sentences build ease";
    case "repair":
      return strong
        ? "Restores warmth quickly and gently after tension"
        : mod
          ? "Reconnects reliably after a short cool-off"
          : "Tends to hold distance and wait - small warm check-ins bridge the gap";
  }
}

export const DIMENSION_TOOLTIPS: Record<DimensionId, string> = {
  ownership:
    "Taking responsibility for your own emotions and offering clean apologies without blaming others.",
  autonomy:
    "Feeling calm with personal space, slow replies, and separate routines without reading rejection.",
  deescalation:
    "Catching rising heat early and calling a calm, time-boxed pause before sharp words land.",
  non_reactive:
    "Listening to understand before defending - checking assumptions instead of hearing hidden attacks.",
  direct_expression:
    "Naming hurt, boundaries, and sensitive topics plainly instead of going quiet or hoping they guess.",
  repair:
    "Reaching out after conflict to restore warmth and debrief calmly rather than sulking or waiting.",
};
