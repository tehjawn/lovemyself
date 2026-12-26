import type {
  AssessmentDimensionMeta,
  AssessmentMode,
  AssessmentQuestion,
  LikertValue,
} from "./types";

export const LIKERT_OPTIONS: { value: LikertValue; label: string; short: string }[] = [
  { value: 1, label: "Never", short: "Never" },
  { value: 2, label: "Rarely", short: "Rarely" },
  { value: 3, label: "Sometimes", short: "Sometimes" },
  { value: 4, label: "Often", short: "Often" },
  { value: 5, label: "Always", short: "Always" },
];

export const ASSESSMENT_DIMENSIONS: AssessmentDimensionMeta[] = [
  {
    id: "ownership",
    label: "Emotional Ownership & Accountability",
    shortLabel: "Ownership",
    description: "Holding responsibility for your internal state and offering clean apologies.",
    questionIds: [1, 2, 3, 4, 25, 31],
  },
  {
    id: "autonomy",
    label: "Autonomy & Differentiation",
    shortLabel: "Autonomy",
    description: "Staying grounded with space, separate time, and independent routines.",
    questionIds: [5, 6, 7, 8, 26, 32],
  },
  {
    id: "deescalation",
    label: "Conflict De-escalation & Composure",
    shortLabel: "De-escalation",
    description: "Slowing heat down before words or exits cause avoidable harm.",
    questionIds: [9, 10, 11, 12, 27, 33],
  },
  {
    id: "non_reactive",
    label: "Non-Reactive Communication",
    shortLabel: "Non-Reactive",
    description: "Listening to understand before defending or reading hidden criticism.",
    questionIds: [13, 14, 15, 16, 28, 34],
  },
  {
    id: "direct_expression",
    label: "Direct Expression & Vulnerability",
    shortLabel: "Directness",
    description: "Naming needs and tender topics plainly instead of withdrawing or hinting.",
    questionIds: [17, 18, 19, 20, 29, 35],
  },
  {
    id: "repair",
    label: "Post-Conflict Repair & Reconnection",
    shortLabel: "Repair",
    description: "Bridging distance cleanly after tension without sulking or scorekeeping.",
    questionIds: [21, 22, 23, 24, 30, 36],
  },
];

/**
 * 36 intuitive behavioral-frequency questions (6 per dimension: 3 positive, 3 reverse).
 * - Quick mode (default): 18 curated core items (3 per dimension, ~2 min) marked `quick: true`
 * - Thorough mode: all 36 items (6 per dimension, ~5 min) for deeper nuance
 * IDs 1-30 remain aligned with prior dimensions for full backward compatibility.
 */
export const ASSESSMENT_QUESTIONS: AssessmentQuestion[] = [
  // 1. Ownership (6 items: 3 positive, 3 reverse; Quick = 2, 4, 25)
  {
    id: 1,
    dimension: "ownership",
    text: "When I'm in a bad mood, I tend to blame the people around me for it.",
    reverse: true,
  },
  {
    id: 2,
    dimension: "ownership",
    text: "Even when someone triggers me, I take responsibility for how I react.",
    reverse: false,
    quick: true,
  },
  {
    id: 3,
    dimension: "ownership",
    text: "I can share what I'm feeling without making the other person feel at fault.",
    reverse: false,
  },
  {
    id: 4,
    dimension: "ownership",
    text: "When I apologize, I catch myself adding excuses or pointing out what they did too.",
    reverse: true,
    quick: true,
  },
  {
    id: 25,
    dimension: "ownership",
    text: "When I make a mistake, I own it plainly instead of spiraling into shame or excuses.",
    reverse: false,
    quick: true,
  },
  {
    id: 31,
    dimension: "ownership",
    text: "When I feel frustrated or let down, I expect the other person to figure out why and fix my mood.",
    reverse: true,
  },

  // 2. Autonomy (6 items: 3 positive, 3 reverse; Quick = 5, 8, 26)
  {
    id: 5,
    dimension: "autonomy",
    text: "When someone I care about is slow to text back, I get anxious or assume something is wrong.",
    reverse: true,
    quick: true,
  },
  {
    id: 6,
    dimension: "autonomy",
    text: "I cancel my own plans, hobbies, or alone time just to keep someone close happy.",
    reverse: true,
  },
  {
    id: 7,
    dimension: "autonomy",
    text: "I feel genuinely at ease spending a full weekend by myself.",
    reverse: false,
  },
  {
    id: 8,
    dimension: "autonomy",
    text: "When someone close wants space or an evening apart, I respect it without feeling rejected.",
    reverse: false,
    quick: true,
  },
  {
    id: 26,
    dimension: "autonomy",
    text: "When someone close to me is stressed or upset, their mood pulls my whole day off balance.",
    reverse: true,
    quick: true,
  },
  {
    id: 32,
    dimension: "autonomy",
    text: "I can stay warm and close to someone I care about even when we disagree on a preference or plan.",
    reverse: false,
  },

  // 3. De-escalation (6 items: 3 positive, 3 reverse; Quick = 9, 12, 27)
  {
    id: 9,
    dimension: "deescalation",
    text: "In the heat of a disagreement, I say sharp things I regret once I cool down.",
    reverse: true,
    quick: true,
  },
  {
    id: 10,
    dimension: "deescalation",
    text: "When tension spikes, I shut down completely or walk away without saying when I'll be back.",
    reverse: true,
  },
  {
    id: 11,
    dimension: "deescalation",
    text: "When a conversation starts getting heated, I deliberately slow down and lower my tone.",
    reverse: false,
  },
  {
    id: 12,
    dimension: "deescalation",
    text: "When I feel overwhelmed mid-conflict, I ask for a short break and come back once I'm calm.",
    reverse: false,
    quick: true,
  },
  {
    id: 27,
    dimension: "deescalation",
    text: "I notice my body getting tense - like a tight jaw or racing chest - before I react out loud.",
    reverse: false,
    quick: true,
  },
  {
    id: 33,
    dimension: "deescalation",
    text: "Once I feel activated in a tough talk, I push to settle everything immediately even when we're both overwhelmed.",
    reverse: true,
  },

  // 4. Non-Reactive Communication (6 items: 3 positive, 3 reverse; Quick = 13, 16, 28)
  {
    id: 13,
    dimension: "non_reactive",
    text: "Everyday feedback or neutral comments easily feel like personal criticism to me.",
    reverse: true,
    quick: true,
  },
  {
    id: 14,
    dimension: "non_reactive",
    text: "While someone is bringing up a concern, I'm already rehearsing my defense in my head.",
    reverse: true,
  },
  {
    id: 15,
    dimension: "non_reactive",
    text: "When someone brings up a problem with me, my first instinct is to explain why I'm not wrong.",
    reverse: true,
  },
  {
    id: 16,
    dimension: "non_reactive",
    text: "Before replying in a tense talk, I check that I understood their point first.",
    reverse: false,
    quick: true,
  },
  {
    id: 28,
    dimension: "non_reactive",
    text: "When something someone says rubs me the wrong way, I ask what they meant instead of assuming the worst.",
    reverse: false,
    quick: true,
  },
  {
    id: 34,
    dimension: "non_reactive",
    text: "I can hear someone's hurt or disappointment without immediately taking it as proof that I'm failing.",
    reverse: false,
  },

  // 5. Direct Expression & Vulnerability (6 items: 3 positive, 3 reverse; Quick = 17, 20, 29)
  {
    id: 17,
    dimension: "direct_expression",
    text: "When someone hurts my feelings, I go quiet and pretend I'm fine instead of telling them.",
    reverse: true,
    quick: true,
  },
  {
    id: 18,
    dimension: "direct_expression",
    text: "I put off uncomfortable conversations - like boundaries, money, or the future - hoping they'll resolve on their own.",
    reverse: true,
  },
  {
    id: 19,
    dimension: "direct_expression",
    text: "When something is bothering me, I hope people close to me will pick up on it without me having to say it.",
    reverse: true,
  },
  {
    id: 20,
    dimension: "direct_expression",
    text: "I can tell someone plainly what bothers me or what I need, without blaming them.",
    reverse: false,
    quick: true,
  },
  {
    id: 29,
    dimension: "direct_expression",
    text: "I can say no or set a clear boundary kindly, without feeling guilty or over-explaining.",
    reverse: false,
    quick: true,
  },
  {
    id: 35,
    dimension: "direct_expression",
    text: "When something feels awkward or vulnerable, I can share what I'm actually afraid of instead of brushing it off.",
    reverse: false,
  },

  // 6. Post-Conflict Repair & Reconnection (6 items: 3 positive, 3 reverse; Quick = 21, 24, 30)
  {
    id: 21,
    dimension: "repair",
    text: "After a disagreement, I stay cold or distant for hours instead of clearing the air.",
    reverse: true,
    quick: true,
  },
  {
    id: 22,
    dimension: "repair",
    text: "After tension with someone close, I wait for them to make the first move to reconnect.",
    reverse: true,
  },
  {
    id: 23,
    dimension: "repair",
    text: "Once things calm down after a rough moment, I check in to hear how it felt from their side.",
    reverse: false,
  },
  {
    id: 24,
    dimension: "repair",
    text: "Even if we haven't solved every detail yet, I reach out with warmth to show we're still on the same team.",
    reverse: false,
    quick: true,
  },
  {
    id: 30,
    dimension: "repair",
    text: "Even after an issue seems settled, I hold onto quiet resentment or keep score internally.",
    reverse: true,
    quick: true,
  },
  {
    id: 36,
    dimension: "repair",
    text: "When someone apologizes or tries to smooth things over, I can soften and meet them halfway.",
    reverse: false,
  },
];

export const QUICK_ASSESSMENT_QUESTIONS: AssessmentQuestion[] =
  ASSESSMENT_QUESTIONS.filter((q) => q.quick);

export function getQuestionsForMode(mode: AssessmentMode): AssessmentQuestion[] {
  return mode === "thorough" ? ASSESSMENT_QUESTIONS : QUICK_ASSESSMENT_QUESTIONS;
}

export function inferAttemptModeLabel(answerCount: number): string {
  if (answerCount <= 18) return "Quick · 18q";
  if (answerCount >= 34) return "Thorough · 36q";
  return `${answerCount}q`;
}
