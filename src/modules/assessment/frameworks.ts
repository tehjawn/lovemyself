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

export type LensCategoryId = "body" | "mind" | "connection";

export const LENS_CATEGORIES: {
  id: LensCategoryId;
  label: string;
  hint: string;
}[] = [
  { id: "body", label: "Steadying Your Body", hint: "Pause, breath, and nervous-system calm" },
  { id: "mind", label: "Understanding Your Mind", hint: "Thoughts, inner parts, and kind accountability" },
  { id: "connection", label: "Connecting With Others", hint: "Closeness, clear needs, and repair" },
];

export interface ClinicalFrameworkReading {
  id: FrameworkIconKey;
  name: string;
  plainTitle: string;
  shortTag: string;
  category: LensCategoryId;
  score: number;
  signal: string;
  tooltip: string;
  status: "strong" | "moderate" | "growth";
  primaryDimension: DimensionId;
  secondaryDimension?: DimensionId;
}

interface FrameworkDef {
  id: FrameworkIconKey;
  name: string;
  plainTitle: string;
  shortTag: string;
  category: LensCategoryId;
  tooltip: string;
  primary: DimensionId;
  secondary?: DimensionId;
  strong: string;
  moderate: string;
  growth: string;
}

/**
 * The 14 Clinical Frameworks Matrix with plain-English titles, categories,
 * and concise tooltips explaining what each psychological lens looks at.
 */
export const FRAMEWORK_DEFS: FrameworkDef[] = [
  {
    id: "gottman",
    name: "Gottman Method",
    plainTitle: "Repairing Friction",
    shortTag: "Gottman",
    category: "connection",
    tooltip:
      "Research-backed relationship model tracking defensiveness, stonewalling, and small repair bids that restore warmth.",
    primary: "non_reactive",
    secondary: "repair",
    strong: "Low defensiveness & quick repair",
    moderate: "Warm tone, soften defensiveness",
    growth: "Watch defensiveness & pulling back",
  },
  {
    id: "attachment",
    name: "Attachment Theory",
    plainTitle: "Closeness & Space",
    shortTag: "Attachment",
    category: "connection",
    tooltip:
      "How safe your nervous system feels with closeness vs. space - secure, anxious (closeness worry), or avoidant (pulling back).",
    primary: "autonomy",
    secondary: "direct_expression",
    strong: "Earned secure base",
    moderate: "Sensitive to distance cues",
    growth: "Space can stir closeness worry",
  },
  {
    id: "bowen",
    name: "Bowen Systems",
    plainTitle: "Staying Grounded Together",
    shortTag: "Bowen",
    category: "connection",
    tooltip:
      "Self-differentiation: staying emotionally connected to people you love without losing your own calm, values, or identity.",
    primary: "autonomy",
    secondary: "ownership",
    strong: "High self-differentiation",
    moderate: "Steady emotional balance",
    growth: "Absorbs others' stress easily",
  },
  {
    id: "nvc",
    name: "Nonviolent Communication",
    plainTitle: "Asking Clearly",
    shortTag: "NVC",
    category: "connection",
    tooltip:
      "Naming an observation, a feeling, a need, and a clear request - without blame or mind-reading.",
    primary: "direct_expression",
    secondary: "non_reactive",
    strong: "Clear needs & requests",
    moderate: "Clearer with simple requests",
    growth: "Needs often stay unspoken",
  },
  {
    id: "dbt",
    name: "Dialectical Behavior Therapy",
    plainTitle: "Calm Under Heat",
    shortTag: "DBT",
    category: "body",
    tooltip:
      "Practical distress-tolerance and pause skills for riding out intense emotions without saying things you regret.",
    primary: "deescalation",
    strong: "Strong distress tolerance",
    moderate: "Steady pause habit forming",
    growth: "Building early pause reflex",
  },
  {
    id: "act",
    name: "Acceptance & Commitment",
    plainTitle: "Making Space for Feelings",
    shortTag: "ACT",
    category: "body",
    tooltip:
      "Letting uncomfortable feelings be present without letting them hijack your choices or values.",
    primary: "ownership",
    secondary: "autonomy",
    strong: "High emotional willingness",
    moderate: "Growing discomfort tolerance",
    growth: "Learning to sit with discomfort",
  },
  {
    id: "eft",
    name: "Emotionally Focused Therapy",
    plainTitle: "Reaching Back Out",
    shortTag: "EFT",
    category: "connection",
    tooltip:
      "Maps recurring pursue/withdraw cycles and builds safe emotional bids to reconnect after distance.",
    primary: "repair",
    secondary: "direct_expression",
    strong: "Accessible & responsive",
    moderate: "Brief cool-off before reconnecting",
    growth: "Pulling back before reconnecting",
  },
  {
    id: "cbt",
    name: "Cognitive Behavioral Therapy",
    plainTitle: "Checking Your Story",
    shortTag: "CBT",
    category: "mind",
    tooltip:
      "Gently checking automatic assumptions - like mind-reading or hearing neutral remarks as hidden criticism.",
    primary: "non_reactive",
    secondary: "direct_expression",
    strong: "Reality-checks assumptions",
    moderate: "Occasional mind-reading habit",
    growth: "Tends to assume hidden critique",
  },
  {
    id: "polyvagal",
    name: "Polyvagal Theory",
    plainTitle: "Body & Nervous System",
    shortTag: "Polyvagal",
    category: "body",
    tooltip:
      "Nervous-system states: Ventral Vagal (safe & open), Sympathetic (fight/flight heat), and Dorsal Vagal (freeze/shut down).",
    primary: "deescalation",
    secondary: "repair",
    strong: "Calm & socially anchored",
    moderate: "Alternates heat & quiet shutdown",
    growth: "Quick stress-response shift",
  },
  {
    id: "karpman",
    name: "Karpman Drama Triangle",
    plainTitle: "Stepping Out of Blame",
    shortTag: "Karpman",
    category: "mind",
    tooltip:
      "Everyday stress roles (feeling helpless, blaming, or over-fixing) people slip into instead of staying grounded and accountable.",
    primary: "ownership",
    secondary: "direct_expression",
    strong: "Grounded, accountable stance",
    moderate: "Occasional stepping back",
    growth: "Can slip into fixing or blame",
  },
  {
    id: "mbt",
    name: "Mentalization (MBT)",
    plainTitle: "Seeing Both Sides",
    shortTag: "MBT",
    category: "mind",
    tooltip:
      "Holding both your own inner experience and the other person's perspective in mind at the same time - even when upset.",
    primary: "non_reactive",
    secondary: "ownership",
    strong: "Holds both perspectives clearly",
    moderate: "Curiosity dips under stress",
    growth: "Harder to see both sides when upset",
  },
  {
    id: "self_compassion",
    name: "Self-Compassion",
    plainTitle: "Kind Accountability",
    shortTag: "Compassion",
    category: "mind",
    tooltip:
      "Owning mistakes cleanly with warmth instead of harsh self-criticism, which makes sincere apologies much easier.",
    primary: "ownership",
    secondary: "repair",
    strong: "Clean, kind accountability",
    moderate: "Owns errors with some tension",
    growth: "Self-criticism makes apologies heavy",
  },
  {
    id: "ta",
    name: "Transactional Analysis",
    plainTitle: "Grounded Adult Voice",
    shortTag: "TA",
    category: "body",
    tooltip:
      "Everyday communication stances: calm, direct Adult presence vs. reactive or pulled-back habits under heat.",
    primary: "repair",
    secondary: "deescalation",
    strong: "Grounded adult stance",
    moderate: "Quiet pull-back after tension",
    growth: "Shifts out of calm adult under heat",
  },
  {
    id: "ifs",
    name: "Internal Family Systems",
    plainTitle: "Inner Protectors",
    shortTag: "IFS",
    category: "mind",
    tooltip:
      "Noticing when a protective part (defending, pleasing, or pulling away) steps in for your calm, steady Self.",
    primary: "non_reactive",
    secondary: "deescalation",
    strong: "Self-led under friction",
    moderate: "Protective reflex mid-conflict",
    growth: "Protective parts step in quickly",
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
      plainTitle: def.plainTitle,
      shortTag: def.shortTag,
      category: def.category,
      score,
      signal: status === "strong" ? def.strong : status === "moderate" ? def.moderate : def.growth,
      tooltip: def.tooltip,
      status,
      primaryDimension: def.primary,
      secondaryDimension: def.secondary,
    };
  });
}

export function getDimensionBand(percent: number): {
  label: "Strong" | "Steady" | "Growing" | "Building";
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
      barClass: "bg-zinc-300/70",
    };
  }
  if (percent >= 42) {
    return {
      label: "Growing",
      colorClass: "text-amber-300",
      barClass: "bg-amber-400/75",
    };
  }
  return {
    label: "Building",
    colorClass: "text-cyan-300",
    barClass: "bg-cyan-400/70",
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
