import type { DimensionId } from "@/modules/assessment/types";

export interface EmotionalMaturityCard {
  id: string;
  dimension: DimensionId;
  tag: string;
  front: string;
  back: string;
}

export const DEFAULT_ACTIVE_DECK_IDS: string[] = [
  "em-1",
  "em-2",
  "em-3",
  "em-4",
  "em-5",
  "em-6",
  "em-7",
  "em-8",
  "em-9",
  "em-10",
];

export const PRESET_CARD_TAGS = [
  "Boundaries & Space",
  "Boundaries",
  "Regulation",
  "Accountability",
  "Differentiation",
  "Communication",
  "Repair",
  "Self-Awareness",
] as const;

export const DIMENSION_DEFAULT_TAG: Record<DimensionId, string> = {
  ownership: "Accountability",
  autonomy: "Boundaries & Space",
  deescalation: "Regulation",
  non_reactive: "Self-Awareness",
  direct_expression: "Communication",
  repair: "Repair",
};

export function inferDimensionFromTag(tag: string): DimensionId {
  const lower = tag.trim().toLowerCase();
  if (lower.includes("accountab") || lower.includes("owner")) return "ownership";
  if (
    lower.includes("boundar") ||
    lower.includes("space") ||
    lower.includes("differentiat") ||
    lower.includes("autonom")
  ) {
    return "autonomy";
  }
  if (lower.includes("regulat") || lower.includes("de-escal") || lower.includes("calm")) {
    return "deescalation";
  }
  if (lower.includes("self-aware") || lower.includes("non-react") || lower.includes("react")) {
    return "non_reactive";
  }
  if (lower.includes("communicat") || lower.includes("direct") || lower.includes("vulnerab")) {
    return "direct_expression";
  }
  if (lower.includes("repair") || lower.includes("reconnect")) return "repair";
  return "autonomy";
}

export const CARD_STARTER_TEMPLATES = [
  {
    label: "Boundary script",
    dimension: "autonomy" as DimensionId,
    tag: "Boundaries",
    front: "When someone pushes past my limit on [situation], what do I want to say calmly?",
    back: "I care about us, and I need [clear limit]. If that doesn't work, I will [what I'll do].",
  },
  {
    label: "Pause reminder",
    dimension: "deescalation" as DimensionId,
    tag: "Regulation",
    front: "When I feel [tight chest / urgency / urge to fix], what is my first steady step?",
    back: "Take one slow exhale, step away for 10 minutes, and come back once my tone feels grounded.",
  },
  {
    label: "Repair phrase",
    dimension: "repair" as DimensionId,
    tag: "Repair",
    front: "After a tense moment where I got defensive, how can I open repair cleanly?",
    back: "I noticed I got reactive earlier. I want to understand how that landed for you when you're ready.",
  },
] as const;

/**
 * 36 curated index cards (6 per Emotional Maturity dimension).
 * The default active Practice Deck starts with the 10 core cards (em-1..em-10);
 * all 36 are browsable and toggleable inside the Index Card Library.
 */
export const EMOTIONAL_MATURITY_DECK: EmotionalMaturityCard[] = [
  // ==================== 10 DEFAULT STARTER CARDS (em-1 .. em-10) ====================
  {
    id: "em-1",
    dimension: "autonomy",
    tag: "Boundaries & Space",
    front:
      "Someone says: 'I felt uneasy after our argument and need a few days of space.' What's the mature move?",
    back: "Agree to step back without pushing for a talk, and acknowledge their feeling plainly.",
  },
  {
    id: "em-2",
    dimension: "deescalation",
    tag: "Regulation",
    front:
      "During a disagreement, your chest tightens and you want to fire back a sharp text. Immediate move?",
    back: "Pause briefly, step away to regulate, and reply once you can speak calmly.",
  },
  {
    id: "em-3",
    dimension: "ownership",
    tag: "Accountability",
    front: "Genuine accountability vs. shame-based apologizing?",
    back: "Accountability focuses on the impact of your action and concrete change; shame centers on how bad you feel.",
  },
  {
    id: "em-4",
    dimension: "autonomy",
    tag: "Differentiation",
    front: "What is emotional differentiation?",
    back: "Staying connected to others while keeping a distinct sense of your own thoughts, values, and emotions.",
  },
  {
    id: "em-5",
    dimension: "direct_expression",
    tag: "Communication",
    front: "Example of a non-accusatory ('I'-statement) phrase during conflict?",
    back: "'I felt overwhelmed when the conversation cut off, and I'd like to find a calm time to revisit it.'",
  },
  {
    id: "em-6",
    dimension: "repair",
    tag: "Repair",
    front:
      "A friend pulls back after a tense week and you want to repair without pressure. Best approach?",
    back: "Offer one calm, low-pressure opening and then let them decide if and when to respond.",
  },
  {
    id: "em-7",
    dimension: "ownership",
    tag: "Accountability",
    front: "Why does 'centering your own growth' during an apology often backfire?",
    back: "It shifts focus from the other person's hurt to your self-improvement story, subtly seeking their validation.",
  },
  {
    id: "em-8",
    dimension: "autonomy",
    tag: "Boundaries",
    front: "Healthy personal boundary vs. control?",
    back: "A boundary defines what you will do if a limit is crossed; control dictates what the other person must do.",
  },
  {
    id: "em-9",
    dimension: "repair",
    tag: "Repair",
    front:
      "Two caring people stay silent for weeks fearing they'll 'cross a boundary' by speaking first. Way out?",
    back: "Send a brief, direct message naming the goodwill and offering space to reconnect when ready.",
  },
  {
    id: "em-10",
    dimension: "non_reactive",
    tag: "Self-Awareness",
    front: "Healthy internal response to fair criticism from someone you respect?",
    back: "Feel the initial sting, notice it without spiraling, and check what part of the feedback is useful.",
  },

  // ==================== EXPANDED LIBRARY CARDS (5 TOTAL PER DIMENSION) ====================

  // Ownership (3 more -> 5 total: em-3, em-7, em-11, em-12, em-13)
  {
    id: "em-11",
    dimension: "ownership",
    tag: "Accountability",
    front:
      "You made a mistake and immediately want to explain all the reasons you were stressed. Better move?",
    back: "Name the mistake and its impact plainly first; share context only if they ask, never as an excuse.",
  },
  {
    id: "em-12",
    dimension: "ownership",
    tag: "Self-Awareness",
    front: "Someone points out a blind spot you didn't realize you had. Grounded response?",
    back: "Pause before defending, check if even 20% rings true, and thank them for telling you straight.",
  },
  {
    id: "em-13",
    dimension: "ownership",
    tag: "Accountability",
    front: "You forgot a small promise that mattered to someone close to you. Cleanest way to rebuild trust?",
    back: "Own it without minimizing ('I dropped the ball on that'), fix what you can, and state what you'll do differently.",
  },

  // Autonomy (2 more -> 5 total: em-1, em-4, em-8, em-14, em-15)
  {
    id: "em-14",
    dimension: "autonomy",
    tag: "Boundaries & Space",
    front:
      "Someone asked for space, and you'll both be at the same event this weekend. Mature move?",
    back: "Don't text ahead to 'clear the air' or ask for a quiet talk. Offer a brief, easy hello if paths cross, then give them room.",
  },
  {
    id: "em-15",
    dimension: "autonomy",
    tag: "Differentiation",
    front:
      "Someone close to you comes home quiet and irritable, and you haven't done anything wrong. Grounded stance?",
    back: "Let their mood belong to them without rushing to fix it or assuming you caused it. Stay warm and steady in your own lane.",
  },

  // De-escalation (4 more -> 5 total: em-2, em-16, em-17, em-18, em-19)
  {
    id: "em-16",
    dimension: "deescalation",
    tag: "Regulation",
    front:
      "Voices start rising late at night and both of you are repeating the same points. Best call?",
    back: "Pause cleanly: 'I care about this, and I'm too revved up to listen well. Let's pick this up tomorrow.'",
  },
  {
    id: "em-17",
    dimension: "deescalation",
    tag: "Regulation",
    front: "Why does a 20-minute break work better than pushing through while emotionally flooded?",
    back: "Once stress hormones spike, your brain shifts into defense; your nervous system usually needs 20+ minutes to return to listening mode.",
  },
  {
    id: "em-18",
    dimension: "deescalation",
    tag: "Regulation",
    front: "Someone makes a sharp, unfair jab in the heat of an argument. How do you avoid taking the bait?",
    back: "Slow the pace down and speak to the real issue rather than matching their volume or scoring a point back.",
  },
  {
    id: "em-19",
    dimension: "deescalation",
    tag: "Regulation",
    front:
      "You feel an urgent pull to send a long clarifying paragraph right after a tense moment. Best move?",
    back: "Put the phone down and ride out the urge for 30 minutes. Urgency right after conflict is usually anxiety, not clarity.",
  },

  // Non-Reactive (4 more -> 5 total: em-10, em-20, em-21, em-22, em-23)
  {
    id: "em-20",
    dimension: "non_reactive",
    tag: "Self-Awareness",
    front:
      "A friend takes hours to reply after a normal chat and your mind jumps to 'they're mad at me.' Grounded check?",
    back: "Separate the fact (no reply yet) from the story (they're upset), and stay anchored in your own day.",
  },
  {
    id: "em-21",
    dimension: "non_reactive",
    tag: "Self-Awareness",
    front:
      "Someone cancels plans last minute because they're exhausted, and you feel a sharp sting. Steady move?",
    back: "Notice the disappointment without turning it into rejection; respond kindly and make a calm backup plan for yourself.",
  },
  {
    id: "em-22",
    dimension: "non_reactive",
    tag: "Communication",
    front:
      "You're venting about a rough day and the other person jumps straight into fixing mode. Calm response?",
    back: "Name what you need plainly without snapping: 'I don't need solutions right now - just having you listen helps.'",
  },
  {
    id: "em-23",
    dimension: "non_reactive",
    tag: "Boundaries & Space",
    front: "Before sending an emotional text, what two-question check protects your self-respect?",
    back: "(1) What boundary was stated? (2) Does sending this ease my short-term anxiety or respect the other person's comfort?",
  },

  // Direct Expression (4 more -> 5 total: em-5, em-24, em-25, em-26, em-27)
  {
    id: "em-24",
    dimension: "direct_expression",
    tag: "Communication",
    front:
      "Resentment has been quietly building over an uneven chore split for weeks. Direct, non-blaming opening?",
    back: "Name the pattern plainly before it boils over: 'I've carried most of the cleanup lately and I'm worn down - can we rebalance this?'",
  },
  {
    id: "em-25",
    dimension: "direct_expression",
    tag: "Boundaries",
    front:
      "A friend asks for a big favor on your only free day and you don't have the bandwidth. Clean way to say no?",
    back: "Decline warmly without over-explaining or inventing excuses: 'I can't make it this Saturday - I need the day to recharge.'",
  },
  {
    id: "em-26",
    dimension: "direct_expression",
    tag: "Communication",
    front: "Someone makes a joke at your expense in front of others and it stings. Grounded move?",
    back: "Bring it up calmly in private later: 'That joke earlier actually stung a bit - I'd rather tell you straight than hold onto it.'",
  },
  {
    id: "em-27",
    dimension: "direct_expression",
    tag: "Communication",
    front:
      "You've had a heavy week and want comfort, but your instinct is to go silent and hope they notice. Mature shift?",
    back: "Ask directly for closeness: 'I've had a rough week - could we just sit together for a bit?' Clear asks beat silent tests.",
  },

  // Repair (3 more -> 5 total: em-6, em-9, em-28, em-29, em-30)
  {
    id: "em-28",
    dimension: "repair",
    tag: "Repair",
    front: "You sent a curt, snappy text while stressed yesterday and feel awkward now. Cleanest repair?",
    back: "Send one brief note owning your tone ('My text yesterday was snappy - I was stressed and shouldn't have aimed that at you') with zero demand for reassurance.",
  },
  {
    id: "em-29",
    dimension: "repair",
    tag: "Repair",
    front: "Mid-conversation you glanced at your phone and cut off a story they cared about. Immediate repair?",
    back: "Put the phone face-down, own it in one beat ('Sorry, I got distracted and cut you off - keep going, I'm listening'), and stay present.",
  },
  {
    id: "em-30",
    dimension: "repair",
    tag: "Repair",
    front: "What makes a repair attempt actually land instead of restarting the argument?",
    back: "Owning your part first without a 'but', keeping your tone steady and plain, and leaving room for the other person's pace.",
  },

  // ==================== PRACTICAL ACTION & DISCOMFORT CARDS (1 MORE PER DIMENSION -> 6 EACH) ====================
  {
    id: "em-31",
    dimension: "autonomy",
    tag: "Boundaries",
    front:
      "You held a clear boundary and now feel a heavy wave of guilt tempting you to soften or backtrack. Mature move?",
    back: "Let the guilt sit there without fixing it. Feeling guilty after saying no is an old habit firing, not proof you did something wrong.",
  },
  {
    id: "em-32",
    dimension: "ownership",
    tag: "Self-Awareness",
    front:
      "You already understand *why* you fall into an old pattern, yet you still repeat it in the moment. What bridges the gap?",
    back: "Insight opens the door, but behavior rewires the habit. Pick one uncomfortable 10-second action today and tolerate feeling awkward while doing it.",
  },
  {
    id: "em-33",
    dimension: "deescalation",
    tag: "Regulation",
    front:
      "A relative or parent refuses to hear your perspective or change a recurring hurtful habit. What protects your peace?",
    back: "Stop auditioning for a version of them that isn't showing up. Accept their current limits and choose a level of contact that stays steady for you.",
  },
  {
    id: "em-34",
    dimension: "non_reactive",
    tag: "Boundaries",
    front:
      "You say no to a request and immediately feel pulled to list five excuses so they won't be upset. Grounded shift?",
    back: "Keep your no kind and brief without justifying, arguing, defending, or explaining. Over-explaining invites negotiation over your own limit.",
  },
  {
    id: "em-35",
    dimension: "direct_expression",
    tag: "Communication",
    front:
      "You keep saying 'it's fine' to avoid awkwardness, yet quiet resentment is building underneath. Honest move?",
    back: "Trade short-term comfort for long-term honesty. Say what doesn't work while it's still small, before resentment starts speaking for you.",
  },
  {
    id: "em-36",
    dimension: "repair",
    tag: "Boundaries & Space",
    front:
      "You realize you're always the one smoothing things over and chasing repair after tension. Grounded recalibration?",
    back: "Step back from over-functioning and notice whether the other person meets you halfway. Real repair is shared, not carried by one person alone.",
  },
];

const CUSTOM_TAG_TONES = [
  "border-teal-400/25 bg-teal-500/10 text-teal-200",
  "border-indigo-400/25 bg-indigo-500/10 text-indigo-200",
  "border-orange-300/25 bg-orange-400/10 text-orange-200",
  "border-cyan-400/25 bg-cyan-500/10 text-cyan-200",
] as const;

export function getTagToneClass(tag: string): string {
  switch (tag) {
    case "Boundaries & Space":
    case "Boundaries":
      return "border-sky-400/25 bg-sky-500/10 text-sky-200";
    case "Regulation":
      return "border-emerald-400/25 bg-emerald-500/10 text-emerald-200";
    case "Accountability":
      return "border-amber-400/25 bg-amber-500/10 text-amber-200";
    case "Differentiation":
    case "Self-Awareness":
      return "border-violet-400/25 bg-violet-500/10 text-violet-200";
    case "Communication":
    case "Repair":
      return "border-rose-300/25 bg-rose-400/10 text-rose-200";
    default: {
      const normalized = tag.trim().toLowerCase();
      if (!normalized) {
        return "border-[var(--border-strong)] bg-white/[0.04] text-zinc-200";
      }
      let hash = 0;
      for (let i = 0; i < normalized.length; i++) {
        hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
      }
      return CUSTOM_TAG_TONES[hash % CUSTOM_TAG_TONES.length];
    }
  }
}
