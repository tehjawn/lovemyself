export interface EmotionalMaturityCard {
  id: string;
  tag: string;
  front: string;
  back: string;
}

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

export const CARD_STARTER_TEMPLATES = [
  {
    label: "Boundary script",
    tag: "Boundaries",
    front: "When someone pushes past my limit on [situation], what do I want to say calmly?",
    back: "I care about us, and I need [clear limit]. If that doesn't work, I will [what I'll do].",
  },
  {
    label: "Pause reminder",
    tag: "Regulation",
    front: "When I feel [tight chest / urgency / urge to fix], what is my first steady step?",
    back: "Take one slow exhale, step away for 10 minutes, and come back once my tone feels grounded.",
  },
  {
    label: "Repair phrase",
    tag: "Repair",
    front: "After a tense moment where I got defensive, how can I open repair cleanly?",
    back: "I noticed I got reactive earlier. I want to understand how that landed for you when you're ready.",
  },
] as const;

export const EMOTIONAL_MATURITY_DECK: EmotionalMaturityCard[] = [
  {
    id: "em-1",
    tag: "Boundaries & Space",
    front:
      "Someone says: 'I felt uneasy after our argument and need a few days of space.' What's the mature move?",
    back: "Agree to step back without pushing for a talk, and acknowledge their feeling plainly.",
  },
  {
    id: "em-2",
    tag: "Regulation",
    front:
      "During a disagreement, your chest tightens and you want to fire back a sharp text. Immediate move?",
    back: "Pause briefly, step away to regulate, and reply once you can speak calmly.",
  },
  {
    id: "em-3",
    tag: "Accountability",
    front: "Genuine accountability vs. shame-based apologizing?",
    back: "Accountability focuses on the impact of your action and concrete change; shame centers on how bad you feel.",
  },
  {
    id: "em-4",
    tag: "Differentiation",
    front: "What is emotional differentiation?",
    back: "Staying connected to others while keeping a distinct sense of your own thoughts, values, and emotions.",
  },
  {
    id: "em-5",
    tag: "Communication",
    front: "Example of a non-accusatory ('I'-statement) phrase during conflict?",
    back: "'I felt overwhelmed when the conversation cut off, and I'd like to find a calm time to revisit it.'",
  },
  {
    id: "em-6",
    tag: "Repair",
    front:
      "A friend pulls back after a tense week and you want to repair without pressure. Best approach?",
    back: "Offer one calm, low-pressure opening and then let them decide if and when to respond.",
  },
  {
    id: "em-7",
    tag: "Accountability",
    front: "Why does 'centering your own growth' during an apology often backfire?",
    back: "It shifts focus from the other person's hurt to your self-improvement story, subtly seeking their validation.",
  },
  {
    id: "em-8",
    tag: "Boundaries",
    front: "Healthy personal boundary vs. control?",
    back: "A boundary defines what you will do if a limit is crossed; control dictates what the other person must do.",
  },
  {
    id: "em-9",
    tag: "Repair",
    front:
      "Two caring people stay silent for weeks fearing they'll 'cross a boundary' by speaking first. Way out?",
    back: "Send a brief, direct message naming the goodwill and offering space to reconnect when ready.",
  },
  {
    id: "em-10",
    tag: "Self-Awareness",
    front: "Healthy internal response to fair criticism from someone you respect?",
    back: "Feel the initial sting, notice it without spiraling, and check what part of the feedback is useful.",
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
