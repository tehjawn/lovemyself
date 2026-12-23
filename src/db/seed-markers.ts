import type { MarkerStatus } from "@/types/mirror";

export interface SeedMarker {
  id: number;
  number: number;
  sign: string;
  status: MarkerStatus;
  takeaway: string;
  category: string;
}

/**
 * The 20 Signs of Emotional Maturity — seeded with a clean, neutral starting state
 * so every person can customize their own journey privately.
 */
export const DEFAULT_MATURITY_MARKERS: SeedMarker[] = [
  {
    id: 1,
    number: 1,
    sign: "Seeing anxiety/fear behind bad behavior",
    status: "building",
    takeaway: "Notice the fear underneath without absorbing the heat",
    category: "Relational",
  },
  {
    id: 2,
    number: 2,
    sign: "Words over mind-reading",
    status: "building",
    takeaway: "Say what you feel plainly instead of guessing or hinting",
    category: "Communication",
  },
  {
    id: 3,
    number: 3,
    sign: "Admitting wrongs & apologizing",
    status: "building",
    takeaway: "Offer clean ownership without excuses or a 'but'",
    category: "Accountability",
  },
  {
    id: 4,
    number: 4,
    sign: "Knowing everyone else is scared/lost too",
    status: "building",
    takeaway: "Hold gentle perspective for yourself and others",
    category: "Perspective",
  },
  {
    id: 5,
    number: 5,
    sign: "Forgiving parents",
    status: "building",
    takeaway: "Unpack family patterns patiently at your own pace",
    category: "Deep Work",
  },
  {
    id: 6,
    number: 6,
    sign: "Waiting until sober, rested, fed & calm",
    status: "building",
    takeaway: "Save hard talks for when your body is steady",
    category: "Regulation",
  },
  {
    id: 7,
    number: 7,
    sign: "Letting go of sulking/grudges",
    status: "building",
    takeaway: "Clear the air kindly instead of keeping score",
    category: "Communication",
  },
  {
    id: 8,
    number: 8,
    sign: "Letting go of perfectionism",
    status: "building",
    takeaway: 'Let "good enough" be genuinely enough',
    category: "Self-Compassion",
  },
  {
    id: 9,
    number: 9,
    sign: "Embracing healthy pessimism",
    status: "building",
    takeaway: "Stay grounded so small bumps don't feel catastrophic",
    category: "Perspective",
  },
  {
    id: 10,
    number: 10,
    sign: "Seeing flaws tied to strengths",
    status: "building",
    takeaway: "Hold a balanced, whole view of yourself and others",
    category: "Perspective",
  },
  {
    id: 11,
    number: 11,
    sign: "Falling in love less hastily",
    status: "building",
    takeaway: "Let consistency show itself before rushing",
    category: "Relational",
  },
  {
    id: 12,
    number: 12,
    sign: "Knowing how you're hard to live with",
    status: "building",
    takeaway: "Notice your own quirks honestly without self-blame",
    category: "Deep Work",
  },
  {
    id: 13,
    number: 13,
    sign: "Forgiving yourself for past mistakes",
    status: "building",
    takeaway: "Own the lesson and release the self-punishment",
    category: "Self-Compassion",
  },
  {
    id: 14,
    number: 14,
    sign: "Making peace with your inner child",
    status: "building",
    takeaway: "Meet older tender wounds with patience and care",
    category: "Deep Work",
  },
  {
    id: 15,
    number: 15,
    sign: "Savoring small everyday pleasures",
    status: "building",
    takeaway: "Anchor your nervous system in simple daily warmth",
    category: "Regulation",
  },
  {
    id: 16,
    number: 16,
    sign: "Caring less about everyone's opinion",
    status: "building",
    takeaway: "Save your energy for close, trusted people",
    category: "Self-Compassion",
  },
  {
    id: 17,
    number: 17,
    sign: "Listening to criticism without armor",
    status: "building",
    takeaway: "Stay curious before jumping to defend yourself",
    category: "Accountability",
  },
  {
    id: 18,
    number: 18,
    sign: "Stepping outside for big-picture perspective",
    status: "building",
    takeaway: "Take a breath before reacting or sending a message",
    category: "Regulation",
  },
  {
    id: 19,
    number: 19,
    sign: "Noticing past coloring reactions",
    status: "building",
    takeaway: "Spot when today's feeling echoes an older story",
    category: "Self-Awareness",
  },
  {
    id: 20,
    number: 20,
    sign: "Friendship built on shared struggles",
    status: "building",
    takeaway: "Build real closeness through honest mutual care",
    category: "Relational",
  },
];
