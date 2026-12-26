import type { FrameworkIconKey } from "@/modules/assessment/frameworks";
import type { DimensionId } from "@/modules/assessment/types";
import type { SoftSpotStage } from "@/types/mirror";

export type EmotionalAgeBandId = "18_23" | "24_29" | "30_37" | "38_45" | "46_plus";

export interface AgeStageProfile {
  id: EmotionalAgeBandId;
  rangeLabel: string;
  minYears: number;
  maxYears: number;
  title: string;
  tagline: string;
  glyphStage: SoftSpotStage;
  feltSense: string;
  nextShift: string;
  dimensions: Record<DimensionId, { level: number; cue: string }>;
  featuredLenses: {
    id: FrameworkIconKey;
    howItShowsUp: string;
  }[];
}

export interface AgeComparisonScenario {
  id: string;
  label: string;
  setup: string;
  dimensionLabel: string;
  responses: Record<
    EmotionalAgeBandId,
    {
      innerReflex: string;
      outerResponse: string;
    }
  >;
}

export const EMOTIONAL_AGE_STAGES: AgeStageProfile[] = [
  {
    id: "18_23",
    rangeLabel: "18–23",
    minYears: 18,
    maxYears: 23,
    title: "Early Footing",
    tagline: "Protecting first, learning where the pause lives.",
    glyphStage: "tender",
    feltSense:
      "Feelings arrive fast and feel urgent. Reactions happen mostly to stop discomfort quickly - defending, shutting down, or hoping the other person notices.",
    nextShift:
      "Noticing your body's earliest warning cue (tight jaw, hot chest) even a few seconds sooner.",
    dimensions: {
      ownership: { level: 30, cue: "Easy for stress to feel like someone else's fault" },
      autonomy: { level: 28, cue: "Silence or distance feels immediately unsettling" },
      deescalation: { level: 26, cue: "Heat builds fast before a break feels possible" },
      non_reactive: { level: 28, cue: "Neutral comments often land like criticism" },
      direct_expression: { level: 30, cue: "Pulling back feels safer than naming hurt" },
      repair: { level: 32, cue: "Waiting for the other person to reach out first" },
    },
    featuredLenses: [
      { id: "polyvagal", howItShowsUp: "Nervous system flips quickly into fight/flight or quiet shutdown." },
      { id: "ifs", howItShowsUp: "Protective parts take the wheel automatically to guard tender spots." },
      { id: "dbt", howItShowsUp: "Learning that an intense wave peaks and passes if you pause." },
    ],
  },
  {
    id: "24_29",
    rangeLabel: "24–29",
    minYears: 24,
    maxYears: 29,
    title: "Finding Steadier Footing",
    tagline: "Spotting old patterns right after they show up.",
    glyphStage: "noticing",
    feltSense:
      "You're building genuine self-awareness. You might still feel the old sting or reflex in the moment, yet you catch it sooner and care deeply about repairing honestly.",
    nextShift:
      "Moving the awareness from 10 minutes after the moment to right inside the moment.",
    dimensions: {
      ownership: { level: 52, cue: "Owns feelings afterward, working on catching spillover" },
      autonomy: { level: 48, cue: "Enjoys solo time, still slightly sensitive to slow replies" },
      deescalation: { level: 46, cue: "Sometimes remembers a break once voices rise" },
      non_reactive: { level: 44, cue: "Notices the urge to defend, still practices listening first" },
      direct_expression: { level: 45, cue: "Plain on everyday topics, quieter on tender hurts" },
      repair: { level: 50, cue: "Wants closeness back, working on making the first warm bid" },
    },
    featuredLenses: [
      { id: "cbt", howItShowsUp: "Catching mind-reading stories after a brief flare of worry." },
      { id: "self_compassion", howItShowsUp: "Replacing harsh self-criticism with gentler accountability." },
      { id: "nvc", howItShowsUp: "Practicing turning quiet frustration into one plain sentence." },
    ],
  },
  {
    id: "30_37",
    rangeLabel: "30–37",
    minYears: 30,
    maxYears: 37,
    title: "Growing in Clarity",
    tagline: "Catching the wave mid-moment and speaking plainly.",
    glyphStage: "noticing",
    feltSense:
      "You can feel a trigger rising while staying connected to your wiser self. Pauses feel natural instead of scary, and you're willing to name tender needs directly.",
    nextShift:
      "Holding curiosity for the other person's inner world even when your own feelings are stirred.",
    dimensions: {
      ownership: { level: 68, cue: "Separates personal stress from the people nearby" },
      autonomy: { level: 66, cue: "Keeps grounding hobbies and routines without guilt" },
      deescalation: { level: 65, cue: "Calls calm, time-boxed breaks and comes back reliably" },
      non_reactive: { level: 62, cue: "Pauses to check intent before building a defense" },
      direct_expression: { level: 64, cue: "Names hurt cleanly instead of hinting or going quiet" },
      repair: { level: 68, cue: "Reaches out warmly after friction to restore connection" },
    },
    featuredLenses: [
      { id: "act", howItShowsUp: "Lets brief discomfort sit beside you while choosing honest action." },
      { id: "gottman", howItShowsUp: "Uses soft start-ups and early repair bids before tension hardens." },
      { id: "attachment", howItShowsUp: "Builds earned security through consistent, plain reassurance." },
    ],
  },
  {
    id: "38_45",
    rangeLabel: "38–45",
    minYears: 38,
    maxYears: 45,
    title: "Steady & Self-Led",
    tagline: "Holding warmth and clear boundaries at the same time.",
    glyphStage: "softening",
    feltSense:
      "Other people's bad moods don't instantly hijack your peace. You listen with genuine curiosity, apologize cleanly without 'but', and treat conflict as a shared problem to solve.",
    nextShift:
      "Deepening effortless ease - letting calm presence soften the whole room naturally.",
    dimensions: {
      ownership: { level: 82, cue: "Offers clean apologies with zero defensiveness" },
      autonomy: { level: 82, cue: "Space feels restorative, never like quiet rejection" },
      deescalation: { level: 80, cue: "Slows the pace gently before voices ever climb" },
      non_reactive: { level: 78, cue: "Rephrases what they heard before answering" },
      direct_expression: { level: 80, cue: "Opens tender topics calmly with warmth and clarity" },
      repair: { level: 84, cue: "Checks in the next day with genuine curiosity" },
    },
    featuredLenses: [
      { id: "bowen", howItShowsUp: "Stays warmly close to someone upset without absorbing their storm." },
      { id: "mbt", howItShowsUp: "Holds both your truth and their perspective clearly under stress." },
      { id: "eft", howItShowsUp: "Names the softer feeling beneath friction so reconnection feels safe." },
    ],
  },
  {
    id: "46_plus",
    rangeLabel: "46–50+",
    minYears: 46,
    maxYears: 60,
    title: "Seasoned & Grounded",
    tagline: "Quiet self-trust, warm curiosity, and effortless repair.",
    glyphStage: "softening",
    feltSense:
      "You still feel every human emotion - grief, irritation, longing - yet none of them feel dangerous. Your presence brings safety, honesty feels lighter than hiding, and repair comes naturally.",
    nextShift:
      "Not a finish line - simply returning gently to this grounded center whenever life tests you.",
    dimensions: {
      ownership: { level: 94, cue: "Full emotional ownership paired with warm self-kindness" },
      autonomy: { level: 94, cue: "Deeply rooted in yourself while welcoming true intimacy" },
      deescalation: { level: 92, cue: "Steady nervous system naturally lowers heat in the room" },
      non_reactive: { level: 92, cue: "Meets sharp moments with open curiosity instead of armor" },
      direct_expression: { level: 92, cue: "Plain, loving truth without hesitation or blame" },
      repair: { level: 95, cue: "Turns every rupture into deeper mutual trust" },
    },
    featuredLenses: [
      { id: "ta", howItShowsUp: "Speaks consistently from a respectful, equal-footing Adult voice." },
      { id: "karpman", howItShowsUp: "Stays cleanly outside blame, guilt, and over-fixing loops." },
      { id: "self_compassion", howItShowsUp: "Imperfect moments feel human, never like a verdict on your worth." },
    ],
  },
];

export function getStageForEmotionalAge(years: number): EmotionalAgeBandId {
  if (years >= 46) return "46_plus";
  if (years >= 38) return "38_45";
  if (years >= 30) return "30_37";
  if (years >= 24) return "24_29";
  return "18_23";
}

export const AGE_COMPARISON_SCENARIOS: AgeComparisonScenario[] = [
  {
    id: "slow_reply",
    label: "A slow text reply",
    setup: "Someone you care about hasn't replied for several hours on a busy afternoon.",
    dimensionLabel: "Autonomy & Attachment",
    responses: {
      "18_23": {
        innerReflex: "Stomach tightens - 'Did I say something wrong? Are they pulling away?'",
        outerResponse: "Checks phone every few minutes or sends a guarded 'Guess you're busy.'",
      },
      "24_29": {
        innerReflex: "Feels the familiar ping of worry, notices it's an old attachment alarm.",
        outerResponse: "Puts phone face down for 20 minutes, though still checks once or twice.",
      },
      "30_37": {
        innerReflex: "Names the worry gently ('My brain is filling in blanks') and returns to the afternoon.",
        outerResponse: "Waits calmly or sends a plain, warm note later with zero passive edge.",
      },
      "38_45": {
        innerReflex: "Assumes they're simply tied up; feels grounded in your own rhythm.",
        outerResponse: "Enjoys your evening and greets them warmly when they resurface.",
      },
      "46_plus": {
        innerReflex: "Quiet trust - closeness doesn't vanish in a few quiet hours.",
        outerResponse: "Completely at ease; if curiosity remains, asks lightly without any charge.",
      },
    },
  },
  {
    id: "chore_comment",
    label: "A neutral remark lands sharp",
    setup: "Your partner says casually, 'Hey, the kitchen counters are still pretty cluttered.'",
    dimensionLabel: "Non-Reactive & CBT",
    responses: {
      "18_23": {
        innerReflex: "Instant heat - hears 'You're lazy and never do enough around here.'",
        outerResponse: "'I worked all day too - why don't you ever notice what I do clean?'",
      },
      "24_29": {
        innerReflex: "Feels a quick defensive spike, catches the urge to snap back right after.",
        outerResponse: "Gets slightly tense, then sighs: 'Sorry, I'm just stretched thin today.'",
      },
      "30_37": {
        innerReflex: "Spots the assumption ('That's logistics, not an attack on my worth').",
        outerResponse: "'Fair point - I lost track of time. Want to knock it out together in 10 minutes?'",
      },
      "38_45": {
        innerReflex: "Stays curious about whether they're stressed rather than bracing for battle.",
        outerResponse: "'Yeah, it piled up today. Are you feeling stretched thin too, or just flagging it?'",
      },
      "46_plus": {
        innerReflex: "Zero armor - hears an ordinary observation with total ease.",
        outerResponse: "'Good catch, I'll clear it right after this - thanks for saying something.'",
      },
    },
  },
  {
    id: "rising_heat",
    label: "A talk starts heating up",
    setup: "A disagreement about weekend plans speeds up and both voices start getting sharper.",
    dimensionLabel: "De-escalation & Polyvagal",
    responses: {
      "18_23": {
        innerReflex: "Heart races; feels urgent to prove your point right now or walk out slamming doors.",
        outerResponse: "Keeps pushing louder until sharp words land that everyone regrets tomorrow.",
      },
      "24_29": {
        innerReflex: "Notices heart pounding halfway through, struggles to stop mid-sentence.",
        outerResponse: "Goes quiet abruptly to avoid exploding, leaving tension hanging in the air.",
      },
      "30_37": {
        innerReflex: "Recognizes sympathetic heat early ('My body is too revved to listen well').",
        outerResponse: "'I care about us and I'm getting too heated. Give me 20 minutes and I'll come right back.'",
      },
      "38_45": {
        innerReflex: "Drops shoulders, slows breath, and protects the relationship over winning.",
        outerResponse: "'Hold on - we're both speeding up. Let's take a breath and slow this way down.'",
      },
      "46_plus": {
        innerReflex: "Calm nervous system anchors the room naturally; keeps warmth in tone.",
        outerResponse: "'I love you and I want to hear what matters to you here. Let's take this one step at a time.'",
      },
    },
  },
  {
    id: "morning_after",
    label: "The quiet morning after tension",
    setup: "You both went to bed frustrated. Neither of you has spoken yet while making coffee.",
    dimensionLabel: "Repair & EFT",
    responses: {
      "18_23": {
        innerReflex: "Pride and hurt whisper: 'They started it - I'm not saying anything first.'",
        outerResponse: "Cold silence stretches through the whole day while resentment quietly grows.",
      },
      "24_29": {
        innerReflex: "Wants closeness back, feels awkward and unsure how to break the ice.",
        outerResponse: "Offers a small polite favor (pouring coffee) while avoiding the topic.",
      },
      "30_37": {
        innerReflex: "Chooses warmth over keeping score, even while feeling a little tender.",
        outerResponse: "'Hey - I hate waking up distant from you. Whenever you're ready, I'd love to reset.'",
      },
      "38_45": {
        innerReflex: "Owns your piece cleanly and feels genuinely curious about their experience.",
        outerResponse: "'I'm sorry my tone got sharp last night. How did that moment feel on your end?'",
      },
      "46_plus": {
        innerReflex: "Sees the rupture as a doorway to deeper closeness, with zero shame.",
        outerResponse: "'Come here for a second. I'm on your team - let's check in gently when we're both rested.'",
      },
    },
  },
];
