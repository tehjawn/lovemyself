import type { YearbookChapter, YearbookPrompt } from "./types";

/**
 * 10 timeless annual reflection chapters distilled from classic end-of-year
 * self-reflection prompts. Each chapter starts with 3 calm core prompts and
 * offers 2-3 optional deeper prompts so users never face an 80-question wall.
 */
export const YEARBOOK_CHAPTERS: YearbookChapter[] = [
  {
    id: "plot",
    title: "Challenges & Wins",
    subtitle: "The plot of the year",
    tone: "oat",
    whisperSource: "wins",
    whisperTitle: "Small wins from this year",
    prompts: [
      {
        id: "plot_older_self",
        chapterId: "plot",
        question:
          "What is something you handled this year that an older version of yourself might have struggled with?",
        hint: "Even a quiet pause, a boundary held, or a hard conversation counts.",
        core: true,
        quick: true,
        quickLabel: "Growth moment",
      },
      {
        id: "plot_unnoticed_pride",
        chapterId: "plot",
        question: "What are you proud of yourself for, even if nobody else noticed?",
        core: true,
        quick: true,
        quickLabel: "Quiet pride",
      },
      {
        id: "plot_challenges_learned",
        chapterId: "plot",
        question: "What were your biggest challenges this year, and what did they teach you?",
        core: true,
      },
      {
        id: "plot_three_wins",
        chapterId: "plot",
        question: "What are three wins (big or small) from this year that deserve more recognition?",
        core: false,
      },
      {
        id: "plot_survival_kit",
        chapterId: "plot",
        question:
          "What helped you get through the harder moments this year? (routines, coping skills, people, or small anchors)",
        core: false,
        quick: true,
        quickLabel: "What steadied you",
      },
    ],
  },
  {
    id: "identity",
    title: "Identity & Inner Growth",
    subtitle: "Meet yourself again",
    tone: "sage",
    whisperSource: "epiphanies",
    whisperTitle: "Epiphanies saved this year",
    prompts: [
      {
        id: "identity_entering_leaving",
        chapterId: "identity",
        question:
          "How would you describe the version of yourself who entered this year versus the person leaving it?",
        core: true,
        quick: true,
        quickLabel: "Then vs. now",
      },
      {
        id: "identity_most_like_self",
        chapterId: "identity",
        question: "When did you feel most like yourself this year?",
        core: true,
      },
      {
        id: "identity_beliefs_changed",
        chapterId: "identity",
        question: "What did you discover about yourself, or what old beliefs about yourself softened?",
        core: true,
      },
      {
        id: "identity_becoming",
        chapterId: "identity",
        question:
          "What kind of person are you growing into next year, and how can you treat yourself with more patience along the way?",
        core: false,
      },
    ],
  },
  {
    id: "emotions",
    title: "Emotional Weather",
    subtitle: "The emotional soundtrack",
    tone: "slate",
    whisperSource: "feelings",
    whisperTitle: "Feelings that visited most",
    prompts: [
      {
        id: "emotions_most_frequent",
        chapterId: "emotions",
        question: "Which emotions showed up most frequently for you this year?",
        core: true,
      },
      {
        id: "emotions_easiest_hardest",
        chapterId: "emotions",
        question: "Which emotions felt easiest to express, and which ones felt hardest to sit with?",
        core: true,
      },
      {
        id: "emotions_make_room",
        chapterId: "emotions",
        question: "What feelings do you want to make more room for next year?",
        core: true,
        quick: true,
        quickLabel: "Feeling to invite",
      },
      {
        id: "emotions_without_judging",
        chapterId: "emotions",
        question:
          "Did you allow yourself to feel difficult emotions without judging yourself? What would emotional acceptance look like day to day?",
        core: false,
      },
    ],
  },
  {
    id: "mindset",
    title: "Thoughts & Mindset",
    subtitle: "The mental replay",
    tone: "clay",
    whisperSource: "patterns",
    whisperTitle: "Patterns noticed this year",
    prompts: [
      {
        id: "mindset_occupied_space",
        chapterId: "mindset",
        question: "What thoughts or worries occupied the most space in your mind this year?",
        core: true,
      },
      {
        id: "mindset_assumptions",
        chapterId: "mindset",
        question: "What assumptions did you catch yourself making about yourself or others?",
        core: true,
      },
      {
        id: "mindset_comparison",
        chapterId: "mindset",
        question:
          "Where did comparison, perfectionism, or harsh self-talk show up, and what helped quiet it?",
        core: true,
      },
      {
        id: "mindset_next_year",
        chapterId: "mindset",
        question: "What steadier mindset or inner reminder do you want to practice next year?",
        core: false,
      },
    ],
  },
  {
    id: "boundaries",
    title: "Boundaries",
    subtitle: "The access policy",
    tone: "sage",
    whisperSource: "patterns",
    whisperTitle: "Patterns & limits noticed",
    prompts: [
      {
        id: "boundaries_kept_slid",
        chapterId: "boundaries",
        question: "What boundaries did you uphold this year, and where did you let them slide?",
        core: true,
        quick: true,
        quickLabel: "Boundary held",
      },
      {
        id: "boundaries_peace_vs_happy",
        chapterId: "boundaries",
        question: "Did you ever confuse keeping the peace with keeping yourself steady or happy?",
        core: true,
      },
      {
        id: "boundaries_permission_no",
        chapterId: "boundaries",
        question: "What do you need to give yourself permission to say no to next year?",
        core: true,
      },
      {
        id: "boundaries_drained_energy",
        chapterId: "boundaries",
        question: "Which situations or dynamics consistently drained your energy?",
        core: false,
      },
    ],
  },
  {
    id: "wellness",
    title: "Body & Restoration",
    subtitle: "The maintenance report",
    tone: "sage",
    whisperSource: "feelings",
    whisperTitle: "Nervous system snapshots",
    prompts: [
      {
        id: "wellness_warning_signs",
        chapterId: "wellness",
        question: "What were your earliest warning signs that you were getting overwhelmed or burnt out?",
        core: true,
      },
      {
        id: "wellness_regulated",
        chapterId: "wellness",
        question: "What activities, habits, or places actually helped regulate your nervous system?",
        core: true,
      },
      {
        id: "wellness_rest_no_guilt",
        chapterId: "wellness",
        question: "Did you allow yourself to rest without feeling guilty?",
        core: true,
      },
      {
        id: "wellness_body_care",
        chapterId: "wellness",
        question:
          "How did you care for your sleep, movement, and mental health this year, and what one small care commitment feels realistic next year?",
        core: false,
      },
    ],
  },
  {
    id: "rhythm",
    title: "Everyday Rhythm & Space",
    subtitle: "Routines & environment",
    tone: "oat",
    whisperSource: "none",
    whisperTitle: "Everyday rhythm",
    prompts: [
      {
        id: "rhythm_typical_day",
        chapterId: "rhythm",
        question: "How did your typical days start and end this year, and what actually supported you?",
        core: true,
      },
      {
        id: "rhythm_environment_best",
        chapterId: "rhythm",
        question:
          "Did your home and daily spaces feel restful? Which environments brought out the best in you (or dysregulated you)?",
        core: true,
      },
      {
        id: "rhythm_supportive_routine",
        chapterId: "rhythm",
        question:
          "What would a realistic, feel-good morning and evening rhythm look like next year without feeling rigid?",
        core: true,
      },
      {
        id: "rhythm_ideal_feeling",
        chapterId: "rhythm",
        question:
          "If your ideal environment had a feeling, what would it feel like, and did you spend enough time outside or in nature?",
        core: false,
      },
    ],
  },
  {
    id: "people",
    title: "Your People",
    subtitle: "Connections & relationships",
    tone: "clay",
    whisperSource: "people",
    whisperTitle: "People in your circle",
    prompts: [
      {
        id: "people_supported",
        chapterId: "people",
        question: "Who made you feel genuinely supported this year, and which relationships felt reciprocal?",
        core: true,
        quick: true,
        quickLabel: "Who held space",
      },
      {
        id: "people_showed_up",
        chapterId: "people",
        question: "How did you show up for the people you care about, and did you express your needs cleanly?",
        core: true,
      },
      {
        id: "people_nurture_repair",
        chapterId: "people",
        question: "Are there relationships you want to nurture, gently repair, or create more space from next year?",
        core: true,
      },
      {
        id: "people_qualities_next",
        chapterId: "people",
        question: "What qualities do you want more of in the people you surround yourself with next year?",
        core: false,
      },
    ],
  },
  {
    id: "work_values",
    title: "Work, Values & Joy",
    subtitle: "Purpose, priorities & play",
    tone: "slate",
    whisperSource: "wins",
    whisperTitle: "Moments that mattered",
    prompts: [
      {
        id: "values_time_energy",
        chapterId: "work_values",
        question:
          "What actually received most of your time and energy this year, and did your daily choices match what matters most to you?",
        core: true,
      },
      {
        id: "work_energized_drained",
        chapterId: "work_values",
        question:
          "What parts of your work or creative life energized you, what drained you, and what accomplishment deserves credit?",
        core: true,
      },
      {
        id: "joy_unwind_play",
        chapterId: "work_values",
        question:
          "How did you genuinely unwind and have fun this year? What would a year with more joy and less obligation look like?",
        core: true,
      },
      {
        id: "values_non_negotiables",
        chapterId: "work_values",
        question: "What are your three non-negotiable priorities moving into next year?",
        core: false,
      },
      {
        id: "joy_want_to_try",
        chapterId: "work_values",
        question: "What have you been wanting to try, learn, or explore for fun that you kept putting off?",
        core: false,
      },
    ],
  },
  {
    id: "next_chapter",
    title: "Gratitude & Next Chapter",
    subtitle: "What you are carrying forward",
    tone: "oat",
    whisperSource: "epiphanies",
    whisperTitle: "Wisdom to carry forward",
    prompts: [
      {
        id: "gratitude_ordinary",
        chapterId: "next_chapter",
        question: "What ordinary moments or people are you unexpectedly grateful for this year?",
        core: true,
      },
      {
        id: "gratitude_remember_season",
        chapterId: "next_chapter",
        question: "What do you most want to remember about this season of your life?",
        core: true,
      },
      {
        id: "next_goals_grace",
        chapterId: "next_chapter",
        question:
          "What matters most to focus on next year, and how will you measure progress with grace instead of perfectionism?",
        core: true,
        quick: true,
        quickLabel: "Next year's north star",
      },
      {
        id: "next_past_goals",
        chapterId: "next_chapter",
        question:
          "Looking back at hopes you had at the start of this year, what progress can you celebrate even if the finish line shifted?",
        core: false,
      },
    ],
  },
];

export const ALL_YEARBOOK_PROMPTS: YearbookPrompt[] = YEARBOOK_CHAPTERS.flatMap(
  (ch) => ch.prompts
);

export const QUICK_YEARBOOK_PROMPTS: YearbookPrompt[] = ALL_YEARBOOK_PROMPTS.filter(
  (p) => p.quick
);

export const YEARBOOK_PROMPT_MAP = new Map<string, YearbookPrompt>(
  ALL_YEARBOOK_PROMPTS.map((p) => [p.id, p])
);

export const YEARBOOK_CHAPTER_MAP = new Map<string, YearbookChapter>(
  YEARBOOK_CHAPTERS.map((ch) => [ch.id, ch])
);
