export type ConceptGroup = "body" | "mind" | "connection" | "support";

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
  { id: "support", label: "Care & Support", dot: "bg-sky-300" },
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
  {
    id: "nervous_system_reset",
    term: "Nervous System Reset",
    group: "body",
    summary: "Signaling physical safety to your body - especially through slower exhales - so fight-or-flight dials down.",
    cue: "Exhaling slightly longer than you inhale directly slows your heart rate.",
  },

  // Mind & Inner Patterns
  {
    id: "emotional_regulation",
    term: "Emotional Regulation",
    group: "mind",
    summary: "Working with your feelings so you can pause and choose your response instead of acting on raw impulse.",
    cue: "Regulation doesn't mean feeling nothing - it means staying in the driver's seat.",
  },
  {
    id: "triggers_soft_spots",
    term: "Triggers & Soft Spots",
    group: "mind",
    summary: "Moments, tones, or silences that spark a reaction stronger than the present situation alone explains.",
    cue: "A big reaction usually points to an older bruise asking for care, not a flaw.",
  },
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
    id: "rumination",
    term: "Rumination",
    group: "mind",
    summary: "Replaying a conversation or mistake on a loop hoping to solve it, while mostly amplifying stress.",
    cue: "If a thought hasn't brought a new insight after 5 minutes, shift to movement or writing.",
  },
  {
    id: "people_pleasing",
    term: "People-Pleasing (Fawning)",
    group: "mind",
    summary: "Saying yes or smoothing things over automatically to avoid tension, even at the cost of your own needs.",
    cue: "Notice where 'I don't mind' is quietly hiding a real preference.",
  },
  {
    id: "over_explaining_jade",
    term: "Over-Explaining (JADE)",
    group: "mind",
    summary: "Justifying, arguing, defending, or over-explaining a reasonable boundary in hopes the other person won't be disappointed.",
    cue: "A calm 'no' doesn't need a courtroom defense - extra reasons invite negotiation.",
  },
  {
    id: "insight_vs_execution",
    term: "Insight vs. Execution",
    group: "mind",
    summary: "Understanding why a pattern started without yet practicing the uncomfortable new action that rewires it.",
    cue: "Awareness opens the door; tolerating one small, awkward action today walks through it.",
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
    id: "vulnerability",
    term: "Vulnerability",
    group: "connection",
    summary: "Sharing what you genuinely feel, need, or fear without putting up armor or demanding a guaranteed outcome.",
    cue: "Quiet honesty builds real closeness far faster than trying to look invincible.",
  },
  {
    id: "accountability_vs_shame",
    term: "Accountability vs. Shame",
    group: "connection",
    summary: "Accountability looks honestly at the impact of an action and what to do differently; shame shrinks into 'I am bad'.",
    cue: "Shame makes people hide or get defensive; accountability actually repairs trust.",
  },
  {
    id: "differentiation",
    term: "Self-Differentiation",
    group: "connection",
    summary: "Staying warmly close to someone upset without absorbing their storm as your own.",
    cue: "You can care deeply while keeping your own feet on the floor.",
  },
  {
    id: "boundaries_vs_control",
    term: "Boundaries vs. Control",
    group: "connection",
    summary: "A boundary defines what you will do if a limit is crossed; control tries to dictate what another person must do.",
    cue: "Healthy boundaries require no one else's permission to hold calmly.",
  },
  {
    id: "boundaries_vs_walls",
    term: "Boundaries vs. Walls",
    group: "connection",
    summary: "Boundaries explain what keeps you open and steady; walls quietly shut people out.",
    cue: "Clear kindness protects closeness rather than pushing it away.",
  },
  {
    id: "emotional_space",
    term: "Emotional Space",
    group: "connection",
    summary: "Stepping back for a clear window of time during tension so both people can cool down and return steadily.",
    cue: "Healthy space comes with reassurance ('I care and want to talk tonight') rather than cold silence.",
  },
  {
    id: "active_listening",
    term: "Active Listening",
    group: "connection",
    summary: "Listening to understand someone's experience before preparing your defense, fix, or counter-point.",
    cue: "Reflecting back what you heard ('So it felt like...') lowers tension almost instantly.",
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
    id: "silent_resentment",
    term: "Silent Resentment",
    group: "connection",
    summary: "Quiet bitterness that builds whenever you say yes on the outside while feeling crossed or drained on the inside.",
    cue: "Resentment is usually an unspoken boundary asking to be said plainly while it's still small.",
  },
  {
    id: "emotional_unavailability",
    term: "Emotional Unavailability",
    group: "connection",
    summary: "Consistently pulling away from closeness, vulnerability, or honest repair - often to stay shielded from feeling overwhelmed.",
    cue: "Pay attention to steady behavior over time, not just warm words in easy moments.",
  },
  {
    id: "accepting_limits",
    term: "Accepting Someone's Limits",
    group: "connection",
    summary: "Seeing clearly what another person is currently willing or able to offer instead of exhausting yourself trying to persuade them to change.",
    cue: "Acceptance isn't approval - it's clarity that frees you to protect your own peace.",
  },

  // Care & Support
  {
    id: "emotional_maturity",
    term: "Emotional Maturity",
    group: "support",
    summary: "The steady capacity to feel hard emotions honestly, own your impact, and stay kind without losing yourself.",
    cue: "It's a set of learnable daily habits - never a fixed personality trait.",
  },
  {
    id: "support_group",
    term: "Support Group",
    group: "support",
    summary: "A small, regular gathering of people walking through similar emotional or life challenges, led by peers or a facilitator.",
    cue: "Hearing 'me too' from real people breaks the quiet belief that you're the only one.",
  },
  {
    id: "support_circle",
    term: "Support Circle",
    group: "support",
    summary: "A handful of trusted friends, family, or mentors you can lean on instead of carrying tender days alone.",
    cue: "You don't need dozens of people - 2 or 3 safe ones change how stress feels.",
  },
  {
    id: "therapy_vs_coaching",
    term: "Therapy vs. Coaching",
    group: "support",
    summary: "Therapy pairs you with a licensed clinician for healing, deeper patterns, and mental health; coaching focuses on practical habits and future goals.",
    cue: "Both can help - therapy is the safer fit when older wounds or overwhelm keep resurfacing.",
  },
  {
    id: "sliding_scale",
    term: "Sliding Scale",
    group: "support",
    summary: "Reduced therapy session fees adjusted to what you can comfortably afford, offered by many therapists and clinics.",
    cue: "It's completely normal to ask 'Do you offer a sliding scale?' on an intro call.",
  },
  {
    id: "grounding",
    term: "Grounding",
    group: "support",
    summary: "Simple physical cues (slow exhales, feeling your feet, naming what you see) that pull your mind out of a spiral and back to right now.",
    cue: "Helps most when your thoughts are racing faster than your body can keep up.",
  },
];

const CONCEPT_MAP = new Map<string, AppendixConcept>(
  APPENDIX_CONCEPTS.map((c) => [c.id, c])
);

export function getConceptById(id: string): AppendixConcept | undefined {
  return CONCEPT_MAP.get(id);
}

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
