export type ConceptGroup = "body" | "mind" | "connection";

export interface AppendixConcept {
  id: string;
  term: string;
  group: ConceptGroup;
  summary: string;
  cue: string;
}

export const CONCEPT_GROUPS: { id: ConceptGroup; label: string; dot: string }[] = [
  { id: "body", label: "Body & Nervous System", dot: "bg-emerald-400" },
  { id: "mind", label: "Mind & Inner Patterns", dot: "bg-amber-300" },
  { id: "connection", label: "Closeness & Repair", dot: "bg-rose-300" },
];

export const APPENDIX_CONCEPTS: AppendixConcept[] = [
  // Body & Nervous System
  {
    id: "window_of_tolerance",
    term: "Window of Tolerance",
    group: "body",
    summary: "The steady zone where you can feel strong emotions and still think clearly.",
    cue: "Above it feels revved up; below it feels numb or shut down.",
  },
  {
    id: "flooding",
    term: "Emotional Flooding",
    group: "body",
    summary: "When stress hormones spike so fast your brain shifts from listening into survival.",
    cue: "A 15-20 minute pause lets your heart rate settle before talking again.",
  },
  {
    id: "affect_labeling",
    term: "Affect Labeling",
    group: "body",
    summary: "Putting a simple, specific word on a feeling ('stung', 'drained') to quiet alarm.",
    cue: "Naming a feeling gently lowers amygdala reactivity in seconds.",
  },
  {
    id: "co_regulation",
    term: "Co-Regulation",
    group: "body",
    summary: "How one calm voice, soft gaze, or steady breath helps another nervous system settle.",
    cue: "Safety spreads from body to body before logic ever lands.",
  },
  {
    id: "distress_tolerance",
    term: "Distress Tolerance",
    group: "body",
    summary: "Riding out an intense emotional wave without acting impulsively to escape it.",
    cue: "Most un-fueled waves peak and begin easing within 90 seconds.",
  },

  // Mind & Inner Patterns
  {
    id: "emotional_reasoning",
    term: "Emotional Reasoning",
    group: "mind",
    summary: "Treating a loud feeling right now ('I feel anxious') as proof of a harsh fact.",
    cue: "Why Deep Reflection works best in a steadier moment, not mid-wave.",
  },
  {
    id: "protective_parts",
    term: "Protective Parts",
    group: "mind",
    summary: "Automatic reflexes (defending, pleasing, shutting down) trying to shield older hurts.",
    cue: "Noticing 'a part of me feels guarded' creates instant breathing room.",
  },
  {
    id: "mind_reading",
    term: "Mind-Reading",
    group: "mind",
    summary: "Filling in silent blanks with a harsh assumption about what someone else thinks.",
    cue: "One curious question replaces hours of quiet tension.",
  },
  {
    id: "self_compassion",
    term: "Self-Compassion",
    group: "mind",
    summary: "Meeting your own slip-ups with warmth instead of shame, making honesty feel safe.",
    cue: "Less shame leads to cleaner, faster apologies without excuses.",
  },
  {
    id: "emotional_granularity",
    term: "Emotional Granularity",
    group: "mind",
    summary: "Distinguishing subtle feelings ('restless' vs. 'lonely' vs. 'stung') beyond 'bad'.",
    cue: "Sharper words make it much clearer what you actually need.",
  },

  // Closeness & Repair
  {
    id: "differentiation",
    term: "Self-Differentiation",
    group: "connection",
    summary: "Staying warmly close to someone upset without absorbing their storm as your own.",
    cue: "You can care deeply while keeping your own feet on the floor.",
  },
  {
    id: "repair_bid",
    term: "Repair Bid",
    group: "connection",
    summary: "A small phrase, touch, or gentle humor that lowers heat and says 'same team'.",
    cue: "Matters far more than never getting triggered in the first place.",
  },
  {
    id: "soft_startup",
    term: "Soft Start-Up",
    group: "connection",
    summary: "Opening a hard topic gently with 'I feel...' rather than blame or sharp tone.",
    cue: "The first 30 seconds usually set the course of the whole talk.",
  },
  {
    id: "pursue_withdraw",
    term: "Pursue / Withdraw Loop",
    group: "connection",
    summary: "When one person pushes harder for closeness while the other pulls away to stay safe.",
    cue: "Treat the cycle itself as the shared opponent - not each other.",
  },
  {
    id: "earned_security",
    term: "Earned Security",
    group: "connection",
    summary: "Building steady trust in closeness and space later in life through consistent habits.",
    cue: "Attachment patterns are learned habits, never permanent labels.",
  },
  {
    id: "boundaries_vs_walls",
    term: "Boundaries vs. Walls",
    group: "connection",
    summary: "Boundaries explain what keeps you open and steady; walls quietly shut people out.",
    cue: "Clear kindness protects closeness rather than pushing it away.",
  },
];

export const LANGUAGE_SIGNAL_GLOSSARY = [
  {
    label: "Restraint",
    bar: "bg-emerald-400/80",
    summary: "Pausing before reacting, holding calm boundaries, and choosing plain words over impulse.",
  },
  {
    label: "Defensiveness",
    bar: "bg-rose-400/75",
    summary: "Bracing or explaining yourself quickly when a remark lands like criticism.",
  },
  {
    label: "Hedging",
    bar: "bg-amber-400/75",
    summary: "Softening a real feeling with qualifiers ('maybe', 'I guess', 'just') when directness feels tender.",
  },
  {
    label: "Over-Explaining",
    bar: "bg-orange-400/75",
    summary: "Adding extra justification to manage how someone else might misread your intent.",
  },
  {
    label: "Blame-Shifting",
    bar: "bg-violet-400/75",
    summary: "Framing a moment around what someone else caused ('they always', 'made me') instead of your own feeling.",
  },
];
