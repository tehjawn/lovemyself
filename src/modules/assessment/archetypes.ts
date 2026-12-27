export type ArchetypeTier = "steady" | "protective";

export interface ArchetypeGuideEntry {
  name: string;
  tier: ArchetypeTier;
  ageRange: string;
  scoreRange: string;
  tone: "emerald" | "amber" | "rose" | "zinc";
  summary: string;
  drivenBy: string;
  exampleBehavior: string;
  nextShift: string;
}

export const ARCHETYPE_GUIDES: ArchetypeGuideEntry[] = [
  // ==================== STEADIER TIERS (VERTICAL PROGRESSION) ====================
  {
    name: "Calm Connector",
    tier: "steady",
    ageRange: "~43 to 50+",
    scoreRange: "82%+",
    tone: "emerald",
    summary:
      "Grounded and present under tension. You can feel strong emotions without letting them steer your tone, and you repair early without losing yourself.",
    drivenBy: "Consistent steadiness across all 6 skills",
    exampleBehavior:
      "When a conversation heats up, you notice your chest tighten, call a calm 15-minute pause with reassurance, and come back curious instead of defensive.",
    nextShift:
      "Stay playful and curious - let steadiness stay warm rather than rigid.",
  },
  {
    name: "Self-Aware Responder",
    tier: "steady",
    ageRange: "~38 to ~42",
    scoreRange: "68% - 81%",
    tone: "emerald",
    summary:
      "A solid emotional foundation. You catch most old reflexes quickly and care deeply about honesty and repair, with one or two tender edges still strengthening.",
    drivenBy: "Strong overall foundation with 1-2 gentler growth edges",
    exampleBehavior:
      "You still feel the sting of criticism or silence, yet you pause before replying and usually catch yourself before an old habit takes over.",
    nextShift:
      "Bring the same calm you already have on good days into your 1-2 tenderest moments.",
  },

  // ==================== PROTECTIVE & GROWTH STYLES (PARALLEL PATTERNS < 68%) ====================
  {
    name: "Growing Anchor",
    tier: "protective",
    ageRange: "~18 to ~37",
    scoreRange: "Under 68%",
    tone: "zinc",
    summary:
      "Building steady footing evenly across the board. No single defensive reflex dominates - you are actively replacing older reactions with calmer daily habits.",
    drivenBy: "Balanced developing scores across all 6 skills",
    exampleBehavior:
      "After a rough exchange, you notice what you wished you had said within an hour and feel genuinely open to practicing a steadier phrase next time.",
    nextShift:
      "Pick one small daily anchor (a 3-second pause before answering) and let it compound.",
  },
  {
    name: "Thoughtful Peacekeeper",
    tier: "protective",
    ageRange: "~18 to ~37",
    scoreRange: "Under 68%",
    tone: "amber",
    summary:
      "Protects harmony by smoothing things over or holding hurt quietly. Stepping back feels safer than risking conflict, even when something genuinely stung.",
    drivenBy: "Tenderest in Directness & Repair",
    exampleBehavior:
      "Something bothers you, so you say 'it's fine' to keep the peace - then feel quietly distant for days hoping the tension fades on its own.",
    nextShift:
      "Practice naming small hurts plainly while they are still small ('That landed a little sharp for me').",
  },
  {
    name: "Deeply Attuned",
    tier: "protective",
    ageRange: "~18 to ~37",
    scoreRange: "Under 68%",
    tone: "amber",
    summary:
      "Highly perceptive to shifts in tone, closeness, and space. You care deeply, and when someone pulls back or replies slowly, your nervous system sounds the alarm early.",
    drivenBy: "Tenderest in Autonomy & Self-Differentiation",
    exampleBehavior:
      "A shorter text or someone needing a solo evening quickly pulls your mind into wondering if something is wrong between you.",
    nextShift:
      "Anchor in your own rhythm first before checking in - treat space as neutral rather than rejection.",
  },
  {
    name: "Careful Defender",
    tier: "protective",
    ageRange: "~18 to ~37",
    scoreRange: "Under 68%",
    tone: "amber",
    summary:
      "Quick to brace, explain, or defend when feedback lands sharp. Your reflex is trying to prove your good intent fast before misunderstanding settles in.",
    drivenBy: "Tenderest in Non-Reactive + De-escalation or Ownership",
    exampleBehavior:
      "Someone brings up a frustration and you jump straight into explaining why you did it, accidentally making them feel unheard before the real talk starts.",
    nextShift:
      "Reflect back one sentence of what they felt before sharing your side.",
  },
  {
    name: "Guarded Protector",
    tier: "protective",
    ageRange: "~18 to ~37",
    scoreRange: "Under 68%",
    tone: "rose",
    summary:
      "Keeps quiet armor up when moments feel tense or uncertain. Opening up or reaching out first after a rough patch can feel exposed, so pulling inward feels safer.",
    drivenBy: "Tenderest in Non-Reactive or Repair",
    exampleBehavior:
      "After an awkward disagreement, you brace against being hurt again and wait for the other person to show it's safe before softening.",
    nextShift:
      "Try one low-pressure opening ('I care about us and would love to clear the air when you're ready').",
  },
];

const GUIDE_MAP = new Map<string, ArchetypeGuideEntry>(
  ARCHETYPE_GUIDES.map((g) => [g.name.toLowerCase(), g])
);

export function getArchetypeGuide(name: string | null | undefined): ArchetypeGuideEntry | undefined {
  if (!name) return undefined;
  return GUIDE_MAP.get(name.trim().toLowerCase());
}
