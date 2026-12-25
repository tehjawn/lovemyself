export type CouplesPillarId =
  | "safety"
  | "communication"
  | "repair"
  | "interdependence"
  | "appreciation"
  | "shared_rhythm";

export interface CouplesPillarMeta {
  id: CouplesPillarId;
  label: string;
  shortLabel: string;
  tooltip: string;
}

export const COUPLES_PILLARS: CouplesPillarMeta[] = [
  {
    id: "safety",
    label: "Safety & Trust",
    shortLabel: "Safety",
    tooltip:
      "Feeling emotionally safe to be honest, knowing you're on the same team even on hard days.",
  },
  {
    id: "communication",
    label: "Open Communication",
    shortLabel: "Communication",
    tooltip:
      "Speaking plainly about needs and listening with curiosity instead of bracing to defend.",
  },
  {
    id: "repair",
    label: "Calm Repair",
    shortLabel: "Repair",
    tooltip:
      "Calling gentle pauses before heat rises, apologizing cleanly, and finding warmth again after friction.",
  },
  {
    id: "interdependence",
    label: "Me & We Balance",
    shortLabel: "Balance",
    tooltip:
      "Honoring both individuality and closeness - staying deeply connected without losing yourselves.",
  },
  {
    id: "appreciation",
    label: "Appreciation & Warmth",
    shortLabel: "Warmth",
    tooltip:
      "Noticing everyday kindness, turning toward small bids for connection, and expressing gratitude.",
  },
  {
    id: "shared_rhythm",
    label: "Shared Rhythm",
    shortLabel: "Rhythm",
    tooltip:
      "Moving through life, home, rest, and future plans with mutual care and fairness.",
  },
];

export interface CouplesQuestion {
  id: number;
  pillar: CouplesPillarId;
  text: string;
  reverse?: boolean;
}

export const COUPLES_QUESTIONS: CouplesQuestion[] = [
  // Safety & Trust
  {
    id: 1,
    pillar: "safety",
    text: "When one of us brings up a hurt feeling, we feel heard rather than judged.",
  },
  {
    id: 2,
    pillar: "safety",
    text: "We trust that even during a disagreement, we are still on the same team.",
  },
  {
    id: 3,
    pillar: "safety",
    text: "One of us often walks on eggshells to avoid setting off tension.",
    reverse: true,
  },
  // Open Communication
  {
    id: 4,
    pillar: "communication",
    text: "We ask for what we need plainly instead of hoping the other will guess.",
  },
  {
    id: 5,
    pillar: "communication",
    text: "We pause to check we understood each other before jumping to defend ourselves.",
  },
  {
    id: 6,
    pillar: "communication",
    text: "Sensitive topics tend to get swept under the rug until frustration builds up.",
    reverse: true,
  },
  // Calm Repair
  {
    id: 7,
    pillar: "repair",
    text: "When a conversation heats up, we can take a short break and come back calmer.",
  },
  {
    id: 8,
    pillar: "repair",
    text: "After a misunderstanding, we reach out with warmth instead of staying icy for days.",
  },
  {
    id: 9,
    pillar: "repair",
    text: "Arguments leave lingering distance that takes a long time to melt.",
    reverse: true,
  },
  // Me & We Balance (Interdependence)
  {
    id: 10,
    pillar: "interdependence",
    text: "We both feel free to enjoy solo time, friends, or hobbies without guilt.",
  },
  {
    id: 11,
    pillar: "interdependence",
    text: "We can feel close and supportive without trying to fix or control each other's mood.",
  },
  {
    id: 12,
    pillar: "interdependence",
    text: "Asking for personal space easily feels like rejection between us.",
    reverse: true,
  },
  // Appreciation & Warmth
  {
    id: 13,
    pillar: "appreciation",
    text: "We regularly notice and thank each other for the small everyday things.",
  },
  {
    id: 14,
    pillar: "appreciation",
    text: "When one of us shares something small or exciting, the other turns toward it warmly.",
  },
  {
    id: 15,
    pillar: "appreciation",
    text: "Daily logistics have crowded out warmth, playfulness, or gentle affection lately.",
    reverse: true,
  },
  // Shared Rhythm
  {
    id: 16,
    pillar: "shared_rhythm",
    text: "Household load, planning, and emotional labor feel fairly shared between us.",
  },
  {
    id: 17,
    pillar: "shared_rhythm",
    text: "We make intentional time to check in on our week, energy, and what's ahead.",
  },
  {
    id: 18,
    pillar: "shared_rhythm",
    text: "One of us often feels like we're carrying the mental load alone.",
    reverse: true,
  },
];

export interface CouplesEvaluation {
  overallScore: number;
  pillars: {
    id: CouplesPillarId;
    label: string;
    shortLabel: string;
    percent: number;
    cue: string;
  }[];
  archetype: {
    name: string;
    tagline: string;
  };
  focusPillar: CouplesPillarMeta;
  focusTitle: string;
  focusScript: string;
}

const PILLAR_SCRIPTS: Record<
  CouplesPillarId,
  { title: string; script: string; cueHigh: string; cueMid: string; cueBuild: string }
> = {
  safety: {
    title: "Rebuilding Same-Team Calm",
    script:
      "\"I'm on your team, even when this feels messy. Can we slow down so we both feel safe talking this through?\"",
    cueHigh: "Strong emotional safety and steady mutual trust",
    cueMid: "Warm foundation; naming reassuring intent helps during tense moments",
    cueBuild: "Soften tone early and remind each other you're on the same side",
  },
  communication: {
    title: "Trading Hints for Plain Kindness",
    script:
      "\"Here's what I'm feeling and what would really help me tonight - I'd love to hear how it looks from your side too.\"",
    cueHigh: "Clear, curious listening and honest everyday requests",
    cueMid: "Mostly open; plain requests help keep tiny resentments from stacking",
    cueBuild: "Try one simple 'I feel / I need' sentence before assuming intent",
  },
  repair: {
    title: "Bridging Distance Faster",
    script:
      "\"I hate feeling distant from you. Let's take 15 minutes to breathe, and then I'll make us tea so we can talk gently.\"",
    cueHigh: "Reliable pauses and warm, steady reconnection after friction",
    cueMid: "You come back together; an agreed pause phrase makes hard nights smoother",
    cueBuild: "Practice one small warm gesture first rather than waiting for the other",
  },
  interdependence: {
    title: "Honoring Both Me & We",
    script:
      "\"I love our time together, and I also need an hour to recharge solo - I'm looking forward to catching up after.\"",
    cueHigh: "Healthy interdependence: deeply connected and comfortably individual",
    cueMid: "Good balance; reassuring warmth makes solo space feel easy for both",
    cueBuild: "Pair space requests with a warm return time so closeness stays steady",
  },
  appreciation: {
    title: "Turning Toward Small Bids",
    script:
      "\"I noticed how thoughtful you were today with that - thank you for taking care of us.\"",
    cueHigh: "Rich everyday gratitude, warmth, and playful connection",
    cueMid: "Steady care; naming one specific appreciation a day deepens warmth",
    cueBuild: "Pause once a day to name one tiny thing you appreciated about each other",
  },
  shared_rhythm: {
    title: "Sharing the Weekly Load",
    script:
      "\"Let's spend ten quiet minutes looking at our week so neither of us feels like we're carrying it all alone.\"",
    cueHigh: "Well-synced weekly rhythm and balanced shared care",
    cueMid: "Mostly aligned; a short Sunday check-in keeps plans feeling lighter",
    cueBuild: "Make invisible tasks visible together with kindness, not scorekeeping",
  },
};

export function evaluateCouplesCheckIn(
  answers: Record<number, number>
): CouplesEvaluation {
  const pillars = COUPLES_PILLARS.map((p) => {
    const qs = COUPLES_QUESTIONS.filter((q) => q.pillar === p.id);
    let sum = 0;
    for (const q of qs) {
      const raw = answers[q.id] ?? 3;
      sum += q.reverse ? 6 - raw : raw;
    }
    const min = qs.length;
    const max = qs.length * 5;
    const percent = Math.round(((sum - min) / (max - min)) * 100);
    const meta = PILLAR_SCRIPTS[p.id];
    const cue =
      percent >= 75 ? meta.cueHigh : percent >= 50 ? meta.cueMid : meta.cueBuild;
    return {
      id: p.id,
      label: p.label,
      shortLabel: p.shortLabel,
      percent: Math.max(0, Math.min(100, percent)),
      cue,
    };
  });

  const overallScore = Math.round(
    pillars.reduce((acc, p) => acc + p.percent, 0) / pillars.length
  );

  const sortedLow = [...pillars].sort((a, b) => a.percent - b.percent);
  const focus = COUPLES_PILLARS.find((p) => p.id === sortedLow[0].id) ?? COUPLES_PILLARS[0];
  const scriptMeta = PILLAR_SCRIPTS[focus.id];

  const archetype =
    overallScore >= 80
      ? {
          name: "Rooted & Interdependent",
          tagline: "Warm, steady partnership where both of you feel safe to be yourselves.",
        }
      : overallScore >= 64
        ? {
            name: "Warm & Growing Together",
            tagline: "Real care and connection at the core, with a clear area to gently strengthen.",
          }
        : overallScore >= 46
          ? {
              name: "Finding Your Shared Rhythm",
              tagline: "You care deeply and are actively learning calmer ways to meet in the middle.",
            }
          : {
              name: "Gentle Rebuilding Season",
              tagline: "A tender season - small daily pauses, warmth, and honest check-ins go a long way.",
            };

  return {
    overallScore,
    pillars,
    archetype,
    focusPillar: focus,
    focusTitle: scriptMeta.title,
    focusScript: scriptMeta.script,
  };
}

export function getPillarBarClass(percent: number): string {
  if (percent >= 75) return "bg-emerald-400/80";
  if (percent >= 60) return "bg-zinc-300/70";
  if (percent >= 42) return "bg-amber-400/75";
  return "bg-cyan-400/70";
}
