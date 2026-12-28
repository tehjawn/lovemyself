import type { ResourceBookmarkKind } from "@/types/mirror";

export interface TherapistDirectoryLink {
  id: string;
  name: string;
  focus: string;
  description: string;
  url: string;
}

export const THERAPIST_DIRECTORIES: TherapistDirectoryLink[] = [
  {
    id: "psychology-today",
    name: "Psychology Today",
    focus: "Broadest filterable directory",
    description:
      "Filter licensed therapists by insurance, specialty (attachment, IFS, CBT, couples), and video or in-person availability.",
    url: "https://www.psychologytoday.com/us/therapists",
  },
  {
    id: "open-path",
    name: "Open Path Collective",
    focus: "Affordable sliding scale",
    description:
      "Nonprofit network connecting individuals and couples with vetted therapists offering reduced-fee sessions.",
    url: "https://openpathcollective.org/",
  },
  {
    id: "inclusive-therapists",
    name: "Inclusive Therapists",
    focus: "Culturally responsive care",
    description:
      "Identity-affirming directory focused on trauma-informed, culturally grounded, and LGBTQIA+ affirming practitioners.",
    url: "https://www.inclusivetherapists.com/",
  },
  {
    id: "gottman-referral",
    name: "Gottman Referral Network",
    focus: "Research-backed relationship care",
    description:
      "Find clinicians trained in the Gottman Method for communication, repair, and de-escalation.",
    url: "https://www.gottman.com/couples/find-a-therapist/",
  },
  {
    id: "ifs-directory",
    name: "IFS Institute Directory",
    focus: "Internal Family Systems",
    description:
      "Locate practitioners trained in Internal Family Systems (working gently with protective inner parts).",
    url: "https://ifs-institute.com/practitioners",
  },
  {
    id: "therapyden",
    name: "TherapyDen",
    focus: "Modern, plain-English search",
    description:
      "Warm, easy-to-browse directory with clear filters for session style, identity, and specialties.",
    url: "https://www.therapyden.com/",
  },
];

export const CONSULT_QUESTIONS: { question: string; why: string }[] = [
  {
    question: "What does a typical session with you feel like?",
    why: "Helps you sense whether their pace is structured and practical, or open and exploratory.",
  },
  {
    question: "How do you usually work with relational patterns or emotional overwhelm?",
    why: "Shows how their approach connects to real moments outside the therapy room.",
  },
  {
    question: "How will we know together if our work is helping?",
    why: "Signals collaboration, warmth, and clear feedback rather than guessing.",
  },
];

export interface StarterBookmarkItem {
  id: string;
  kind: ResourceBookmarkKind;
  title: string;
  author: string;
  url: string;
  note: string;
}

export const STARTER_BOOKMARKS: StarterBookmarkItem[] = [
  {
    id: "starter-attached",
    kind: "book",
    title: "Attached",
    author: "Amir Levine & Rachel Heller",
    url: "https://www.attachedthebook.com/",
    note: "Accessible introduction to anxious, avoidant, and secure attachment in adult relationships.",
  },
  {
    id: "starter-nvc",
    kind: "book",
    title: "Nonviolent Communication",
    author: "Marshall B. Rosenberg",
    url: "https://www.cnvc.org/",
    note: "Clear, practical framework for expressing observations, feelings, needs, and requests kindly.",
  },
  {
    id: "starter-no-bad-parts",
    kind: "book",
    title: "No Bad Parts",
    author: "Richard C. Schwartz",
    url: "https://ifs-institute.com/",
    note: "Gentle guide to understanding reactive patterns as protective parts trying to keep you safe.",
  },
  {
    id: "starter-seven-principles",
    kind: "book",
    title: "The Seven Principles for Making Marriage Work",
    author: "John Gottman & Nan Silver",
    url: "https://www.gottman.com/",
    note: "Research-grounded tools for turning toward bids, softening startups, and repairing after conflict.",
  },
  {
    id: "starter-self-compassion",
    kind: "book",
    title: "Self-Compassion",
    author: "Kristin Neff",
    url: "https://self-compassion.org/",
    note: "Evidence-based practices for replacing harsh self-criticism with steady kindness.",
  },
  {
    id: "starter-hold-me-tight",
    kind: "book",
    title: "Hold Me Tight",
    author: "Sue Johnson",
    url: "https://iceeft.com/",
    note: "Emotionally Focused Therapy (EFT) guide to recognizing protest/withdraw loops and building safety.",
  },
  {
    id: "starter-brene-ted",
    kind: "video",
    title: "The Power of Vulnerability",
    author: "Brene Brown (TED)",
    url: "https://www.ted.com/talks/brene_brown_the_power_of_vulnerability",
    note: "Warm 20-minute talk on how honest vulnerability and shame resilience unlock deeper connection.",
  },
  {
    id: "starter-therapy-to-the-point",
    kind: "video",
    title: "Therapy to the Point",
    author: "Jeffrey Meltzer, LMHC (YouTube)",
    url: "https://www.youtube.com/@therapytothepoint",
    note: "Brief, plain-spoken CBT and ACT videos on holding boundaries through guilt, breaking people-pleasing, and closing the gap between insight and action.",
  },
  {
    id: "starter-esther-podcast",
    kind: "podcast",
    title: "Where Should We Begin?",
    author: "Esther Perel",
    url: "https://www.estherperel.com/podcast",
    note: "Real one-time couples sessions that model compassionate curiosity and plain-spoken repair.",
  },
];
