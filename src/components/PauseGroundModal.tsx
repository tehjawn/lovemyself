"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  CloudRain,
  Copy,
  MessageCircleHeart,
  MoonStar,
  Music2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  X,
} from "lucide-react";
import type { AppSpace, PersonalNames } from "@/lib/appSpace";
import { audioSanctuary } from "@/lib/audioController";
import { radialGlow } from "@/lib/glow";
import {
  breathAudio,
  type BreathPhaseKind,
  type MeditationBedId,
} from "@/lib/breathAudio";
import {
  createCouplesAppreciation,
  deleteCouplesAppreciation,
} from "@/lib/couplesStore";
import { getLocalDateKey } from "@/lib/dateUtils";
import { EASE_PEACE, TRANSITION_BACKDROP } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import { isWebMode, webAddWin, webDeleteWin } from "@/lib/webStore";

type ModalStage = "invite" | "prepare" | "breathe" | "complete" | "body" | "feeling" | "words";
type AnchorMode = "breathe" | "bilateral";
type GroundStateId = "heated" | "shutdown" | "misunderstood" | "anxious";
type RhythmId = "calm" | "sigh" | "box" | "rest";
type DurationSec = 60 | 120 | 180 | 0;

interface BreathPhase {
  kind: BreathPhaseKind;
  label: string;
  spokenCue: string;
  cue: string;
  seconds: number;
  glowOpacity: number;
  ringOpacity: number;
  glowColor: string;
  preserveLabel?: boolean;
}

interface BreathRhythm {
  id: RhythmId;
  label: string;
  cadence: string;
  phases: BreathPhase[];
}

const RHYTHMS: BreathRhythm[] = [
  {
    id: "calm",
    label: "Calm",
    cadence: "4-4-6",
    phases: [
      {
        kind: "inhale",
        label: "Breathe in",
        spokenCue: "Breathe in.",
        cue: "Slowly through your nose, letting your belly soften",
        seconds: 4,
        glowOpacity: 0.62,
        ringOpacity: 0.34,
        glowColor: "rgba(153, 167, 141, 0.34)",
      },
      {
        kind: "hold",
        label: "Hold gently",
        spokenCue: "Hold gently.",
        cue: "Rest softly at the top of the breath",
        seconds: 4,
        glowOpacity: 0.48,
        ringOpacity: 0.28,
        glowColor: "rgba(223, 201, 174, 0.30)",
      },
      {
        kind: "exhale",
        label: "Breathe out",
        spokenCue: "Breathe out.",
        cue: "Long, quiet exhale - let your shoulders drop",
        seconds: 6,
        glowOpacity: 0.16,
        ringOpacity: 0.12,
        glowColor: "rgba(148, 168, 162, 0.22)",
      },
    ],
  },
  {
    id: "sigh",
    label: "Sigh",
    cadence: "2+1-6",
    phases: [
      {
        kind: "inhale",
        label: "Breathe in",
        spokenCue: "Breathe in.",
        cue: "Full breath in through your nose",
        seconds: 2,
        glowOpacity: 0.52,
        ringOpacity: 0.3,
        glowColor: "rgba(153, 167, 141, 0.32)",
        preserveLabel: true,
      },
      {
        kind: "inhale",
        label: "Sip in more",
        spokenCue: "Sip in.",
        cue: "One quick top-up breath through your nose",
        seconds: 1,
        glowOpacity: 0.68,
        ringOpacity: 0.38,
        glowColor: "rgba(223, 201, 174, 0.34)",
        preserveLabel: true,
      },
      {
        kind: "exhale",
        label: "Long sigh out",
        spokenCue: "Long sigh out.",
        cue: "Slow, audible exhale - drop your jaw and shoulders",
        seconds: 6,
        glowOpacity: 0.14,
        ringOpacity: 0.11,
        glowColor: "rgba(148, 168, 162, 0.22)",
        preserveLabel: true,
      },
    ],
  },
  {
    id: "box",
    label: "Box",
    cadence: "4-4-4-4",
    phases: [
      {
        kind: "inhale",
        label: "Breathe in",
        spokenCue: "Breathe in.",
        cue: "Steady, unhurried breath in",
        seconds: 4,
        glowOpacity: 0.6,
        ringOpacity: 0.34,
        glowColor: "rgba(153, 167, 141, 0.34)",
      },
      {
        kind: "hold",
        label: "Hold softly",
        spokenCue: "Hold gently.",
        cue: "Keep your jaw and hands relaxed",
        seconds: 4,
        glowOpacity: 0.46,
        ringOpacity: 0.26,
        glowColor: "rgba(223, 201, 174, 0.30)",
      },
      {
        kind: "exhale",
        label: "Breathe out",
        spokenCue: "Breathe out.",
        cue: "Smooth, gentle release",
        seconds: 4,
        glowOpacity: 0.2,
        ringOpacity: 0.14,
        glowColor: "rgba(148, 168, 162, 0.22)",
      },
      {
        kind: "rest",
        label: "Rest empty",
        spokenCue: "Rest softly.",
        cue: "Notice the stillness before the next breath",
        seconds: 4,
        glowOpacity: 0.12,
        ringOpacity: 0.09,
        glowColor: "rgba(153, 167, 141, 0.16)",
      },
    ],
  },
  {
    id: "rest",
    label: "Deep Rest",
    cadence: "4-7-8",
    phases: [
      {
        kind: "inhale",
        label: "Breathe in",
        spokenCue: "Breathe in.",
        cue: "Quietly through your nose",
        seconds: 4,
        glowOpacity: 0.62,
        ringOpacity: 0.34,
        glowColor: "rgba(153, 167, 141, 0.34)",
      },
      {
        kind: "hold",
        label: "Rest full",
        spokenCue: "Hold gently.",
        cue: "No rush - let everything slow down",
        seconds: 7,
        glowOpacity: 0.5,
        ringOpacity: 0.28,
        glowColor: "rgba(223, 201, 174, 0.32)",
      },
      {
        kind: "exhale",
        label: "Slow exhale",
        spokenCue: "Breathe out.",
        cue: "Soft sigh out, letting tension melt",
        seconds: 8,
        glowOpacity: 0.15,
        ringOpacity: 0.11,
        glowColor: "rgba(148, 168, 162, 0.22)",
      },
    ],
  },
];

const DURATIONS: { sec: DurationSec; label: string }[] = [
  { sec: 60, label: "1m" },
  { sec: 120, label: "2m" },
  { sec: 180, label: "3m" },
  { sec: 0, label: "Open" },
];

const SOUND_BEDS: {
  id: MeditationBedId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "drone", label: "Warm Drone", icon: Sparkles },
  { id: "rain_drum", label: "Rain Drum", icon: Music2 },
  { id: "forest", label: "Forest", icon: Trees },
  { id: "rain", label: "Soft Rain", icon: CloudRain },
  { id: "ocean", label: "Ocean", icon: Waves },
  { id: "quiet", label: "Bells Only", icon: Wind },
];

const MEDITATION_VOICE_SPEED = 0.74;
const MEDITATION_VOICE_VOLUME = 0.28;
/** Accurate 1-second breath beat so a 60s reset takes a true 60 seconds */
const BEAT_MS = 1000;
const BEAT_SEC = BEAT_MS / 1000;

const PREPARE_VOICE_LINE_DIM =
  "Find a comfortable spot. Let your shoulders drop, and gently close your eyes.";
const PREPARE_VOICE_LINE_OPEN =
  "Find a comfortable spot. Let your shoulders drop, and settle in.";

const INHALE_VARIATIONS: { label: string; spokenCue: string | null }[] = [
  { label: "In", spokenCue: "In." },
  { label: "In", spokenCue: "And... in." },
  { label: "Breathe", spokenCue: "Breathe." },
  { label: "In", spokenCue: null },
  { label: "In", spokenCue: "And... in." },
];

const HOLD_VARIATIONS: { label: string; spokenCue: string | null }[] = [
  { label: "Hold", spokenCue: "Hold." },
  { label: "Hold", spokenCue: null },
  { label: "Hold", spokenCue: "Softly." },
  { label: "Hold", spokenCue: null },
];

const EXHALE_VARIATIONS: { label: string; spokenCue: string | null }[] = [
  { label: "Out", spokenCue: "Out." },
  { label: "Out", spokenCue: "And... out." },
  { label: "Exhale", spokenCue: "Exhale." },
  { label: "Out", spokenCue: "And... let go." },
  { label: "Out", spokenCue: null },
];

const REST_VARIATIONS: { label: string; spokenCue: string | null }[] = [
  { label: "Rest", spokenCue: "Rest." },
  { label: "Rest", spokenCue: null },
];

function getCyclePhaseCopy(
  phase: BreathPhase,
  cycle: number
): { label: string; spokenCue: string | null } {
  if (cycle === 0 || phase.preserveLabel) {
    return { label: phase.label, spokenCue: cycle === 0 ? phase.spokenCue : null };
  }
  const idx = cycle - 1;
  if (phase.kind === "inhale") {
    return INHALE_VARIATIONS[idx % INHALE_VARIATIONS.length];
  }
  if (phase.kind === "hold") {
    return HOLD_VARIATIONS[idx % HOLD_VARIATIONS.length];
  }
  if (phase.kind === "exhale") {
    return EXHALE_VARIATIONS[idx % EXHALE_VARIATIONS.length];
  }
  return REST_VARIATIONS[idx % REST_VARIATIONS.length];
}

const PREFETCH_VOICE_CUES = [
  PREPARE_VOICE_LINE_DIM,
  "Breathe in.",
  "Hold gently.",
  "Breathe out.",
  "Rest softly.",
  "In.",
  "And... in.",
  "Breathe.",
  "Hold.",
  "Softly.",
  "Out.",
  "And... out.",
  "Exhale.",
  "And... let go.",
  "Rest.",
];

const FLOATING_MOTES = [
  { left: "20%", top: "24%", size: 3.5, dx: "7px", dy: "-14px", dur: "9.2s", delay: "0s" },
  { left: "78%", top: "22%", size: 3, dx: "-8px", dy: "-12px", dur: "10.6s", delay: "1.4s" },
  { left: "82%", top: "66%", size: 3.5, dx: "-6px", dy: "-13px", dur: "9.8s", delay: "0.7s" },
  { left: "18%", top: "68%", size: 3, dx: "8px", dy: "-12px", dur: "11.2s", delay: "2.1s" },
];

const LOTUS_PETAL_ANGLES = [0, 30, 60, 90, 120, 150];

type BodyReleaseId = "shoulders" | "jaw" | "hands";

const BODY_RELEASES: {
  id: BodyReleaseId;
  title: string;
  cue: string;
}[] = [
  {
    id: "shoulders",
    title: "Shoulders",
    cue: "Drop them away from your ears",
  },
  {
    id: "jaw",
    title: "Jaw & tongue",
    cue: "Unclench and let your tongue rest",
  },
  {
    id: "hands",
    title: "Hands & feet",
    cue: "Rest palms open, feel both feet grounded",
  },
];

function BodyReleaseGlyph({
  id,
  released,
}: {
  id: BodyReleaseId;
  released: boolean;
}) {
  if (id === "shoulders") {
    return (
      <svg
        viewBox="0 0 28 28"
        fill="none"
        className={`h-6 w-6 transition-transform duration-500 ${
          released ? "translate-y-[1.5px]" : ""
        }`}
        aria-hidden
      >
        <circle cx="14" cy="7.5" r="3" stroke="currentColor" strokeWidth="1.5" />
        <path
          d={released ? "M5.5 19.5C7 15.2 10.2 13.5 14 13.5C17.8 13.5 21 15.2 22.5 19.5" : "M6 17.5C7.6 13.8 10.5 12.5 14 12.5C17.5 12.5 20.4 13.8 22 17.5"}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M7.5 22L7.5 24M20.5 22L20.5 24"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity={released ? "0.9" : "0.45"}
        />
      </svg>
    );
  }
  if (id === "jaw") {
    return (
      <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6" aria-hidden>
        <path
          d="M6.5 11.5C6.5 17.2 9.8 21 14 21C18.2 21 21.5 17.2 21.5 11.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M10.5 15.5C11.6 16.6 12.8 17.1 14 17.1C15.2 17.1 16.4 16.6 17.5 15.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M9 24.2C10.6 23.4 12.3 23.4 14 24.2C15.7 25 17.4 25 19 24.2"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          opacity={released ? "0.95" : "0.45"}
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6" aria-hidden>
      <path
        d="M5.5 16.5C8 14.5 11 14.8 14 17C17 14.8 20 14.5 22.5 16.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M8.5 13C10.2 10.6 12.2 10.4 14 12.6C15.8 10.4 17.8 10.6 19.5 13"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M6 21.5H22"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity={released ? "0.95" : "0.5"}
      />
    </svg>
  );
}

const GROUND_STATES: {
  id: GroundStateId;
  label: string;
  shortLabel: string;
  hint: string;
  iconBg: string;
  hoverRing: string;
}[] = [
  {
    id: "heated",
    label: "Feeling heated",
    shortLabel: "Feeling heated",
    hint: "Heart racing, urge to react",
    iconBg: "bg-rose-500/12 text-rose-300 border-rose-400/20",
    hoverRing: "hover:border-rose-400/35 hover:bg-rose-500/[0.06]",
  },
  {
    id: "shutdown",
    label: "Wanting to shut down",
    shortLabel: "Shutting down",
    hint: "Going quiet, pulling away",
    iconBg: "bg-sky-500/12 text-sky-300 border-sky-400/20",
    hoverRing: "hover:border-sky-400/35 hover:bg-sky-500/[0.06]",
  },
  {
    id: "misunderstood",
    label: "Feeling misunderstood",
    shortLabel: "Misunderstood",
    hint: "Urge to over-explain",
    iconBg: "bg-amber-500/12 text-amber-300 border-amber-400/20",
    hoverRing: "hover:border-amber-400/35 hover:bg-amber-500/[0.06]",
  },
  {
    id: "anxious",
    label: "Anxious or spiraling",
    shortLabel: "Anxious",
    hint: "Mind racing, loops",
    iconBg: "bg-teal-500/12 text-teal-300 border-teal-400/20",
    hoverRing: "hover:border-teal-400/35 hover:bg-teal-500/[0.06]",
  },
];

function FeelingStateGlyph({ id }: { id: GroundStateId }) {
  if (id === "heated") {
    return (
      <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6" aria-hidden>
        <path
          d="M14 5.5C15.8 8.4 18.8 10.6 18.8 14.5C18.8 17.8 16.7 20.5 14 20.5C11.3 20.5 9.2 17.8 9.2 14.5C9.2 11.9 11 9.8 12.2 8.2C12.3 9.7 13.1 10.5 13.8 10.8C13.4 9 13.6 7.1 14 5.5Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M9.5 23.2C11 22.6 12.5 22.6 14 23.2C15.5 23.8 17 23.8 18.5 23.2"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          opacity="0.55"
        />
      </svg>
    );
  }
  if (id === "shutdown") {
    return (
      <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6" aria-hidden>
        <path
          d="M19.5 17.5C18.2 19.6 15.8 21 13.1 21C8.9 21 5.5 17.6 5.5 13.4C5.5 9.8 8 6.8 11.4 6C10.5 7.5 10.1 9.2 10.3 11.1C10.8 15.1 14.2 17.9 18.2 17.7C18.7 17.7 19.1 17.6 19.5 17.5Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="19.5" cy="9.5" r="1.1" fill="currentColor" opacity="0.55" />
      </svg>
    );
  }
  if (id === "misunderstood") {
    return (
      <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6" aria-hidden>
        <path
          d="M5.5 11.5C7.8 9.2 11.2 9.2 13.5 11.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M14.5 16.5C16.8 18.8 20.2 18.8 22.5 16.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M7.5 15.2C9.5 13.6 12.2 13.6 14 15.2C15.8 16.8 18.5 16.8 20.5 15.2"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          opacity="0.5"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6" aria-hidden>
      <path
        d="M14.2 14C14.2 12.8 15.2 12 16.2 12.2C17.8 12.5 18.5 14.2 17.9 15.8C17.1 18 14.4 19 12.2 18.1C9.4 17 8.2 13.6 9.5 10.8C11 7.6 15 6.3 18.4 7.8C20.5 8.8 21.8 10.6 22.2 12.8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M6.5 21.5H21.5"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        opacity="0.45"
      />
    </svg>
  );
}

function getTailoredScripts(
  stateId: GroundStateId,
  space: AppSpace,
  names: PersonalNames
): { label: string; text: string }[] {
  const p = names.partnerName.trim();
  const who = space === "ourselves" && p ? p : "you";
  const prefix = space === "ourselves" && p ? `Hey ${p}, ` : "";

  switch (stateId) {
    case "heated":
      return [
        {
          label: "Ask for a calm pause",
          text: `${prefix}I care about ${space === "ourselves" ? "us" : "this conversation"} and I can feel myself getting flooded. Can I take 20 minutes to cool down so I can really listen?`,
        },
        {
          label: "Slow the room down",
          text: `${prefix}I don't want to say something I don't mean. Let's pause for a moment and come back to this once we're both calmer.`,
        },
        {
          label: "Quiet reminder to yourself",
          text: "I don't have to solve this in the next two minutes. Waiting until I'm grounded is strength, not avoidance.",
        },
      ];
    case "shutdown":
      return [
        {
          label: "Stay connected while taking space",
          text: `${prefix}I'm feeling a little overwhelmed and starting to go quiet. I'm not shutting ${who} out - I just need a few quiet minutes to gather my words.`,
        },
        {
          label: "Name the hurt plainly",
          text: `${prefix}Something just landed a bit tenderly for me. Can we slow down for a second?`,
        },
        {
          label: "Quiet reminder to yourself",
          text: "Saying 'I need a minute' keeps the door open. I can protect my peace without disappearing.",
        },
      ];
    case "misunderstood":
      return [
        {
          label: "Two calm sentences",
          text: `${prefix}I want to make sure I really heard your side first before I share mine. Can you tell me what felt hardest about that?`,
        },
        {
          label: "Clarify without defending",
          text: `${prefix}My intention wasn't to hurt ${who}, and I can see why it landed poorly. I'm here to work through it together.`,
        },
        {
          label: "Quiet reminder to yourself",
          text: "Being understood feels good, and staying calm works better than explaining five different ways.",
        },
      ];
    case "anxious":
    default:
      return [
        {
          label: "Ask directly instead of guessing",
          text: `${prefix}My mind is filling in some blanks right now and I'd rather check in plainly - are we okay?`,
        },
        {
          label: "Anchor to what is true right now",
          text: "Right now, in this exact minute, I am safe. A strong feeling is not an emergency.",
        },
        {
          label: "Gentle boundary with your phone",
          text: "I can set my phone down for 15 minutes, drink a glass of water, and come back with clearer eyes.",
        },
      ];
  }
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const PURE_FADE = { duration: 0.52, ease: EASE_PEACE };
const BREATH_PREFS_KEY = "lovemyself_breath_prefs_v1";
const VALID_RHYTHM_IDS = new Set<RhythmId>(RHYTHMS.map((r) => r.id));
const VALID_DURATIONS = new Set<DurationSec>([60, 120, 180, 0]);

function readBreathPrefs(): { rhythmId: RhythmId; durationSec: DurationSec } {
  if (typeof window === "undefined") return { rhythmId: "calm", durationSec: 60 };
  try {
    const raw = window.localStorage.getItem(BREATH_PREFS_KEY);
    if (!raw) return { rhythmId: "calm", durationSec: 60 };
    const parsed = JSON.parse(raw) as { rhythmId?: RhythmId; durationSec?: DurationSec };
    const r = parsed.rhythmId && VALID_RHYTHM_IDS.has(parsed.rhythmId) ? parsed.rhythmId : "calm";
    const d =
      typeof parsed.durationSec === "number" && VALID_DURATIONS.has(parsed.durationSec)
        ? parsed.durationSec
        : 60;
    return { rhythmId: r, durationSec: d };
  } catch {
    return { rhythmId: "calm", durationSec: 60 };
  }
}

function saveBreathPrefs(patch: Partial<{ rhythmId: RhythmId; durationSec: DurationSec }>) {
  if (typeof window === "undefined") return;
  try {
    const curr = readBreathPrefs();
    window.localStorage.setItem(BREATH_PREFS_KEY, JSON.stringify({ ...curr, ...patch }));
  } catch {
    // ignore storage errors
  }
}

export function PauseGroundModal({
  open,
  onClose,
  space,
  names,
}: {
  open: boolean;
  onClose: () => void;
  space: AppSpace;
  names: PersonalNames;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [stage, setStage] = useState<ModalStage>("invite");
  const [anchorMode, setAnchorMode] = useState<AnchorMode>("breathe");
  const [bilateralSide, setBilateralSide] = useState<"left" | "right">("left");
  const [bilateralTapPulse, setBilateralTapPulse] = useState<"left" | "right" | null>(null);
  // Silent-by-default calm breathing (safe in hospitals, trains, or shared rooms; 1 tap enables audio/voice)
  const [rhythmId, setRhythmId] = useState<RhythmId>("calm");
  const [durationSec, setDurationSec] = useState<DurationSec>(60);
  const [soundBed, setSoundBed] = useState<MeditationBedId>("quiet");
  const [soundMuted, setSoundMuted] = useState(true);
  const [voiceOn, setVoiceOn] = useState(false);
  const [dimRoom, setDimRoom] = useState(true);
  const [hideNumbers, setHideNumbers] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [paused, setPaused] = useState(false);
  const [prepareCountdown, setPrepareCountdown] = useState<number | null>(null);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(RHYTHMS[0].phases[0].seconds);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cyclesDone, setCyclesDone] = useState(0);
  const [arcKey, setArcKey] = useState(0);

  const [checkedBody, setCheckedBody] = useState<number[]>([]);
  const [selectedState, setSelectedState] = useState<GroundStateId>("heated");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [winSaved, setWinSaved] = useState(false);
  const [savingWin, setSavingWin] = useState(false);

  const phaseRef = useRef(0);
  const secondsLeftRef = useRef(RHYTHMS[0].phases[0].seconds);
  const elapsedSecRef = useRef(0);
  const cyclesRef = useRef(0);
  const voiceOnRef = useRef(false);
  const soundMutedRef = useRef(true);
  const dialogContainerRef = useRef<HTMLDivElement | null>(null);
  const prepareRunIdRef = useRef(0);
  const prepareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prepareVoiceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prepareCountdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  voiceOnRef.current = voiceOn;
  soundMutedRef.current = soundMuted;

  const rhythm = RHYTHMS.find((r) => r.id === rhythmId) ?? RHYTHMS[0];
  const rhythmRef = useRef(rhythm);
  rhythmRef.current = rhythm;
  const currentPhase = rhythm.phases[phaseIdx] ?? rhythm.phases[0];
  const currentPhaseCopy = getCyclePhaseCopy(currentPhase, cyclesDone);

  const clearPrepareTimers = useCallback(() => {
    prepareRunIdRef.current += 1;
    if (prepareTimerRef.current) {
      clearTimeout(prepareTimerRef.current);
      prepareTimerRef.current = null;
    }
    if (prepareVoiceTimerRef.current) {
      clearTimeout(prepareVoiceTimerRef.current);
      prepareVoiceTimerRef.current = null;
    }
    if (prepareCountdownIntervalRef.current) {
      clearInterval(prepareCountdownIntervalRef.current);
      prepareCountdownIntervalRef.current = null;
    }
    setPrepareCountdown(null);
  }, []);

  const speakSoftWhisper = useCallback((line: string): Promise<boolean> => {
    if (!voiceOnRef.current || soundMutedRef.current) {
      return Promise.resolve(false);
    }
    return audioSanctuary.speakGentleCue(line, {
      voice: "af_nicole",
      speed: MEDITATION_VOICE_SPEED,
      volume: MEDITATION_VOICE_VOLUME,
      onStart: () => breathAudio.setVoiceDuck(true),
      onEnd: () => breathAudio.setVoiceDuck(false),
    });
  }, []);

  const prefetchVoiceCues = useCallback(() => {
    for (const cue of PREFETCH_VOICE_CUES) {
      audioSanctuary.prefetchGentleCue(cue, "af_nicole", MEDITATION_VOICE_SPEED);
    }
  }, []);

  const beginActiveSession = useCallback(
    (targetRhythm: BreathRhythm, targetAnchor: AnchorMode = "breathe") => {
      clearPrepareTimers();
      const firstPhase = targetRhythm.phases[0];
      phaseRef.current = 0;
      secondsLeftRef.current = firstPhase.seconds;
      elapsedSecRef.current = 0;
      cyclesRef.current = 0;
      setAnchorMode(targetAnchor);
      setBilateralSide("left");
      setBilateralTapPulse(null);
      setPhaseIdx(0);
      setSecondsLeft(firstPhase.seconds);
      setElapsedSec(0);
      setCyclesDone(0);
      setPaused(false);
      setArcKey((k) => k + 1);
      setStage("breathe");

      if (targetAnchor === "bilateral") {
        audioSanctuary.stopSpeaking();
        if (!soundMutedRef.current) {
          sfx.bilateralTone("left");
        }
        return;
      }

      breathAudio.playBreathPhase(firstPhase.kind, firstPhase.seconds * BEAT_SEC);
      breathAudio.playSecondTick(firstPhase.kind, 0);
      const copy = getCyclePhaseCopy(firstPhase, 0);
      if (copy.spokenCue && voiceOnRef.current && !soundMutedRef.current) {
        void speakSoftWhisper(copy.spokenCue);
      }
    },
    [clearPrepareTimers, speakSoftWhisper]
  );

  const beginActiveBreathing = useCallback(
    (targetRhythm: BreathRhythm) => {
      beginActiveSession(targetRhythm, "breathe");
    },
    [beginActiveSession]
  );

  // Reset calmly on open & clean up audio on close
  useEffect(() => {
    if (!open) {
      clearPrepareTimers();
      breathAudio.stopSession();
      audioSanctuary.stopSpeaking();
      audioSanctuary.setAmbientSuspended(false);
      return;
    }

    const prefs = readBreathPrefs();
    const initialRhythm = RHYTHMS.find((r) => r.id === prefs.rhythmId) ?? RHYTHMS[0];

    setStage("invite");
    setAnchorMode("breathe");
    setBilateralSide("left");
    setBilateralTapPulse(null);
    setRhythmId(prefs.rhythmId);
    setDurationSec(prefs.durationSec);
    setSoundBed("quiet");
    setSoundMuted(true);
    setVoiceOn(false);
    setDimRoom(true);
    setHideNumbers(false);
    setSettingsOpen(false);
    setPaused(false);
    setCheckedBody([]);
    setCopiedIdx(null);
    setWinSaved(false);
    phaseRef.current = 0;
    secondsLeftRef.current = initialRhythm.phases[0].seconds;
    elapsedSecRef.current = 0;
    cyclesRef.current = 0;
    setPrepareCountdown(null);
    setPhaseIdx(0);
    setSecondsLeft(initialRhythm.phases[0].seconds);
    setElapsedSec(0);
    setCyclesDone(0);
    setArcKey((k) => k + 1);
    audioSanctuary.setAmbientSuspended(true);

    return () => {
      clearPrepareTimers();
      breathAudio.stopSession();
      audioSanctuary.stopSpeaking();
      audioSanctuary.setAmbientSuspended(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Sync mute & soundbed smoothly once session audio has started
  useEffect(() => {
    if (!open || stage === "invite") return;
    breathAudio.setMuted(soundMuted);
    if (soundMuted) audioSanctuary.stopSpeaking();
  }, [open, stage, soundMuted]);

  useEffect(() => {
    if (!open || stage === "invite") return;
    breathAudio.setBed(soundBed);
  }, [open, stage, soundBed]);

  // Escape closes settings popover first, otherwise closes modal; Tab stays trapped inside dialog; Space pauses/resumes
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab" && dialogContainerRef.current) {
        const focusables = dialogContainerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (e.key === "Escape") {
        if (settingsOpen) {
          setSettingsOpen(false);
        } else {
          onClose();
        }
        return;
      }
      if (
        e.code === "Space" &&
        stage === "breathe" &&
        !settingsOpen &&
        !(e.target instanceof HTMLButtonElement) &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, stage, settingsOpen]);

  // Main unhurried breath cadence & session timer (with soft per-second tick SFX)
  useEffect(() => {
    if (!open || stage !== "breathe" || paused) return;

    const timer = window.setInterval(() => {
      const nextElapsed = elapsedSecRef.current + 1;
      elapsedSecRef.current = nextElapsed;
      setElapsedSec(nextElapsed);

      if (durationSec > 0 && nextElapsed >= durationSec) {
        setStage("complete");
        breathAudio.playBowl("complete");
        if (voiceOnRef.current && !soundMutedRef.current) {
          window.setTimeout(() => {
            void speakSoftWhisper(
              "Take one last quiet moment. Whenever you're ready, gently open your eyes."
            );
          }, 750);
        }
        return;
      }

      if (anchorMode === "bilateral") {
        return;
      }

      const prevLeft = secondsLeftRef.current;
      if (prevLeft > 1) {
        const nextLeft = prevLeft - 1;
        secondsLeftRef.current = nextLeft;
        setSecondsLeft(nextLeft);

        const activePhase = rhythm.phases[phaseRef.current] ?? rhythm.phases[0];
        const beatIndex = Math.max(0, activePhase.seconds - nextLeft);
        breathAudio.playSecondTick(activePhase.kind, beatIndex);
        return;
      }

      const nextIdx = (phaseRef.current + 1) % rhythm.phases.length;
      phaseRef.current = nextIdx;
      setPhaseIdx(nextIdx);
      setArcKey((k) => k + 1);

      let currentCycle = cyclesRef.current;
      if (nextIdx === 0) {
        currentCycle += 1;
        cyclesRef.current = currentCycle;
        setCyclesDone(currentCycle);
        breathAudio.playBowl("cycle");
      }

      const nextPhase = rhythm.phases[nextIdx];
      secondsLeftRef.current = nextPhase.seconds;
      setSecondsLeft(nextPhase.seconds);

      breathAudio.playBreathPhase(nextPhase.kind, nextPhase.seconds * BEAT_SEC);
      breathAudio.playSecondTick(nextPhase.kind, 0);

      const copy = getCyclePhaseCopy(nextPhase, currentCycle);
      if (copy.spokenCue && voiceOnRef.current && !soundMutedRef.current) {
        void speakSoftWhisper(copy.spokenCue);
      }
    }, BEAT_MS);

    return () => window.clearInterval(timer);
  }, [open, stage, paused, durationSec, rhythm, speakSoftWhisper, anchorMode]);

  // Slow, soothing bilateral grounding cadence (~48 bpm / 1.25s per side - resourcing only, never fast EMDR)
  useEffect(() => {
    if (!open || stage !== "breathe" || anchorMode !== "bilateral" || paused) return;

    const timer = window.setInterval(() => {
      setBilateralSide((prev) => {
        const next = prev === "left" ? "right" : "left";
        if (!soundMutedRef.current) {
          sfx.bilateralTone(next);
        }
        return next;
      });
    }, 1250);

    return () => window.clearInterval(timer);
  }, [open, stage, anchorMode, paused]);

  const handleBilateralTap = (side: "left" | "right") => {
    setBilateralSide(side);
    setBilateralTapPulse(side);
    window.setTimeout(() => {
      setBilateralTapPulse((curr) => (curr === side ? null : curr));
    }, 260);
    if (!soundMutedRef.current) {
      sfx.bilateralTone(side);
    } else {
      sfx.warmUp();
    }
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(8);
      } catch {
        // ignore
      }
    }
  };

  /**
   * Step 1 -> Step 2: Accept invitation, start gentle settle pause, let soft voice finish
   * speaking "Find a comfortable spot...", and count down gently (3..2..1) before starting.
   */
  const handleAcceptInvitation = (targetAnchor: AnchorMode = "breathe") => {
    clearPrepareTimers();
    const runId = prepareRunIdRef.current;
    setAnchorMode(targetAnchor);
    setSettingsOpen(false);
    setStage("prepare");
    audioSanctuary.setAmbientSuspended(true);
    if (targetAnchor === "breathe") {
      breathAudio.startSession(soundBed, soundMuted);
      breathAudio.playBowl("open");
      prefetchVoiceCues();
    } else {
      sfx.tick(520);
    }

    const startGentleCountdown = (beats: number, stepMs: number) => {
      if (prepareRunIdRef.current !== runId) return;
      let remaining = beats;
      setPrepareCountdown(beats);
      if (targetAnchor === "breathe") {
        breathAudio.playSecondTick("countdown", 0);
      }

      prepareCountdownIntervalRef.current = setInterval(() => {
        if (prepareRunIdRef.current !== runId) {
          if (prepareCountdownIntervalRef.current) {
            clearInterval(prepareCountdownIntervalRef.current);
            prepareCountdownIntervalRef.current = null;
          }
          return;
        }
        remaining -= 1;
        if (remaining >= 1) {
          setPrepareCountdown(remaining);
          if (targetAnchor === "breathe") {
            breathAudio.playSecondTick("countdown", beats - remaining);
          }
        } else {
          if (prepareCountdownIntervalRef.current) {
            clearInterval(prepareCountdownIntervalRef.current);
            prepareCountdownIntervalRef.current = null;
          }
          beginActiveSession(rhythmRef.current, targetAnchor);
        }
      }, stepMs);
    };

    const settleLine =
      targetAnchor === "bilateral" || !dimRoom
        ? PREPARE_VOICE_LINE_OPEN
        : PREPARE_VOICE_LINE_DIM;

    // Warm, unhurried arrival beat (~2.3s silent, or right after soft voice finishes)
    prepareVoiceTimerRef.current = setTimeout(() => {
      if (prepareRunIdRef.current !== runId) return;
      void speakSoftWhisper(settleLine).then((spoken) => {
        if (prepareRunIdRef.current !== runId) return;
        const postDelayMs = spoken ? 450 : 420;
        prepareTimerRef.current = setTimeout(() => {
          startGentleCountdown(spoken ? 3 : 2, spoken ? BEAT_MS : 850);
        }, postDelayMs);
      });
    }, 250);
  };

  const handleSelectRhythm = (nextId: RhythmId) => {
    if (nextId === rhythmId && anchorMode === "breathe") return;
    const nextRhythm = RHYTHMS.find((r) => r.id === nextId) ?? RHYTHMS[0];
    setRhythmId(nextId);
    saveBreathPrefs({ rhythmId: nextId });
    setAnchorMode("breathe");
    sfx.tick(520);
    if (stage === "breathe") {
      beginActiveBreathing(nextRhythm);
    }
  };

  const handleContinueLonger = () => {
    setDurationSec(0);
    if (anchorMode === "breathe") {
      breathAudio.startSession(soundBed, soundMuted);
      breathAudio.playBowl("open");
    } else {
      sfx.tick(520);
    }
    beginActiveSession(rhythmRef.current, anchorMode);
  };

  const scripts = getTailoredScripts(selectedState, space, names);

  const handleCopy = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      sfx.tick(590);
      setTimeout(() => setCopiedIdx((c) => (c === idx ? null : c)), 1800);
    } catch {
      // ignore
    }
  };

  const handleSaveAsWin = async () => {
    if (savingWin || winSaved) return;
    setSavingWin(true);
    try {
      const localDate = getLocalDateKey();
      const minutesLabel =
        durationSec > 0 ? `${Math.round(durationSec / 60)}-minute` : "quiet";

      let createdId: string | null = null;

      if (space === "ourselves") {
        const bundle = await createCouplesAppreciation({
          author: "together",
          title: "Paused and grounded before reacting",
          note: `Took a ${minutesLabel} breath meditation and chose steadier words in a tender moment.`,
          sticker: "cloud",
          entryDate: localDate,
        });
        createdId = bundle.appreciations[0]?.id ?? null;
      } else if (isWebMode()) {
        const res = webAddWin({
          title: "Paused for a quiet breathing reset",
          note: `Gave myself a ${minutesLabel} meditation to steady my nervous system.`,
          sticker: "cloud",
          winDate: localDate,
        });
        createdId = res.win.id;
      } else {
        const res = await fetch("/api/wins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Paused for a quiet breathing reset",
            note: `Gave myself a ${minutesLabel} meditation to steady my nervous system.`,
            sticker: "cloud",
            winDate: localDate,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { win?: { id?: string } };
        createdId = data.win?.id ?? null;
      }

      setWinSaved(true);
      sfx.chime();

      const isCouples = space === "ourselves";
      showCalmToast({
        message: isCouples ? "Saved to Appreciations" : "Saved to Small Wins",
        tone: "sage",
        link: {
          label: "View",
          href: isCouples ? "/us/appreciations" : "/wins",
          onNavigate: onClose,
        },
        undo: createdId
          ? {
              onUndo: async () => {
                if (isCouples) {
                  await deleteCouplesAppreciation(createdId!);
                } else if (isWebMode()) {
                  webDeleteWin(createdId!);
                } else {
                  await fetch(`/api/wins/${encodeURIComponent(createdId!)}`, {
                    method: "DELETE",
                  });
                }
                setWinSaved(false);
              },
            }
          : undefined,
      });
    } catch {
      // non-fatal
    } finally {
      setSavingWin(false);
    }
  };

  const toggleBodyRelease = (idx: number) => {
    sfx.pulse(1);
    setCheckedBody((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  // Fixed-size SVG progress ring (never changes dimensions!)
  const ringSize = 164;
  const ringStroke = 2;
  const ringRadius = (ringSize - ringStroke * 2) / 2;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const sessionProgressPct =
    durationSec > 0 ? Math.min(100, (elapsedSec / durationSec) * 100) : 0;

  const isDimmedBreathing = stage === "breathe" && dimRoom && !settingsOpen;

  return (
    <AnimatePresence>
      {open && (
        <div
          ref={dialogContainerRef}
          className="fixed inset-0 z-[140] flex items-start justify-center p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label="Take a Breath"
        >
          {/* Serene backdrop that gently deepens during eyes-closed breathing (pure opacity) */}
          <motion.button
            type="button"
            aria-label="Close Take a Breath"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={TRANSITION_BACKDROP}
            onClick={onClose}
            className={`fixed inset-0 backdrop-blur-xl transition-colors duration-700 cursor-default ${
              isDimmedBreathing ? "bg-[#0a0908]/92" : "bg-black/72"
            }`}
          />

          {/* Pure opacity modal card (3-zone pinned header / scrollable body / pinned footer) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.42, ease: EASE_PEACE }}
            className={`relative z-10 my-auto w-full max-w-lg max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden rounded-[28px] border shadow-[0_32px_90px_-20px_rgba(0,0,0,0.65)] transition-colors duration-700 ${
              isDimmedBreathing
                ? "border-white/[0.06] bg-[#131210]"
                : "border-[var(--border-strong)] bg-[var(--bg-surface)]"
            }`}
          >
            {/* Fixed-size breath-synced ambient radial glow (opacity & warmth only - never scales!) */}
            <motion.div
              aria-hidden
              animate={{
                opacity:
                  stage === "breathe" && !paused
                    ? currentPhase.glowOpacity * (isDimmedBreathing ? 0.42 : 0.6)
                    : stage === "prepare" || stage === "complete"
                      ? 0.34
                      : 0.22,
              }}
              transition={{
                duration:
                  stage === "breathe" && !paused
                    ? currentPhase.seconds * BEAT_SEC
                    : 1.1,
                ease: "easeInOut",
              }}
              style={{
                background: `radial-gradient(ellipse closest-side at 50% 45%, ${
                  stage === "breathe"
                    ? currentPhase.glowColor
                    : "rgba(153, 167, 141, 0.24)"
                } 0%, rgba(153, 167, 141, 0.05) 56%, rgba(153, 167, 141, 0) 94%)`,
              }}
              className="pointer-events-none absolute inset-0 rounded-[28px]"
            />

            {/* Pinned Top Header: Title + Tucked-Away Settings Icon + Close */}
            <div className="relative z-20 shrink-0 flex items-center justify-between gap-3 px-5 sm:px-7 pt-4 sm:pt-6 pb-3.5 sm:pb-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-300/90 shrink-0">
                  <Wind className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-zinc-100 truncate">
                  Take a Breath
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {(stage === "invite" || stage === "prepare" || stage === "breathe") && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.tick(500);
                      setSettingsOpen((v) => !v);
                    }}
                    aria-expanded={settingsOpen}
                    aria-label="Session options"
                    title="Session options (rhythm, sound, voice)"
                    className={`flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
                      settingsOpen
                        ? "bg-white/[0.1] text-zinc-100"
                        : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]"
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Tucked-Away Compact Options Drawer (Hidden by default unless explicitly opened) */}
            <AnimatePresence initial={false}>
              {settingsOpen && (
                <motion.div
                  key="meditation-options"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.36, ease: EASE_PEACE }}
                  className="relative z-20 shrink-0 overflow-hidden border-b border-[var(--border-subtle)] px-5 sm:px-7"
                >
                  <div className="py-3 space-y-2.5 text-xs">
                    {/* Rhythm + Length */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
                      <span className="text-[11px] text-zinc-500">Rhythm</span>
                      <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1">
                        {RHYTHMS.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => handleSelectRhythm(r.id)}
                            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] border transition cursor-pointer ${
                              r.id === rhythmId
                                ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                                : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {r.label} {r.cadence}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-500">Length</span>
                      <div className="inline-flex items-center gap-1">
                        {DURATIONS.map((d) => (
                          <button
                            key={d.label}
                            type="button"
                            onClick={() => {
                              setDurationSec(d.sec);
                              saveBreathPrefs({ durationSec: d.sec });
                              elapsedSecRef.current = 0;
                              setElapsedSec(0);
                              sfx.tick(500);
                            }}
                            className={`rounded-full px-2.5 py-1 text-[11px] border transition cursor-pointer ${
                              d.sec === durationSec
                                ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                                : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Soundscape */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-zinc-500">Soundscape</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSoundMuted((m) => !m);
                            sfx.tick(soundMuted ? 540 : 420);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                        >
                          {soundMuted ? (
                            <>
                              <VolumeX className="h-3 w-3" /> Muted
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3 w-3 text-emerald-300" /> Sound on
                            </>
                          )}
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {SOUND_BEDS.map((bed) => {
                          const Icon = bed.icon;
                          const active = soundBed === bed.id && !soundMuted;
                          return (
                            <button
                              key={bed.id}
                              type="button"
                              onClick={() => {
                                setSoundMuted(false);
                                setSoundBed(bed.id);
                                if (stage === "breathe" || stage === "prepare") {
                                  breathAudio.startSession(bed.id, false);
                                }
                                sfx.tick(510);
                              }}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-2 py-1 text-[11px] transition cursor-pointer ${
                                active
                                  ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                                  : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                              }`}
                            >
                              <Icon className="h-3 w-3 shrink-0" />
                              <span className="truncate">{bed.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Voice, Dim Room, Numbers */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          const currentlyActive = voiceOn && !soundMuted;
                          const next = !currentlyActive;
                          setVoiceOn(next);
                          voiceOnRef.current = next;
                          if (next && soundMuted) {
                            setSoundMuted(false);
                            soundMutedRef.current = false;
                            if (stage === "breathe" || stage === "prepare") {
                              breathAudio.startSession(soundBed, false);
                            }
                          }
                          if (!next) {
                            audioSanctuary.stopSpeaking();
                            breathAudio.setVoiceDuck(false);
                          } else {
                            prefetchVoiceCues();
                          }
                          sfx.tick(next ? 540 : 440);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                          voiceOn && !soundMuted
                            ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                            : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <AudioLines className="h-3 w-3" />
                        Soft voice {voiceOn && !soundMuted ? "on" : "off"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDimRoom((v) => !v);
                          sfx.tick(500);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                          dimRoom
                            ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                            : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <MoonStar className="h-3 w-3" />
                        Eyes-closed dim {dimRoom ? "on" : "off"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHideNumbers((v) => !v);
                          sfx.tick(500);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                          hideNumbers
                            ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                            : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {hideNumbers ? "Numbers hidden" : "Hide numbers"}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Scrollable Center Body (Pinned header & action footer stay always reachable) */}
            <div className="relative z-10 flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain px-5 sm:px-7 py-3 sm:py-6 flex flex-col">
              <AnimatePresence mode="wait">
                {/* ==================== 1. GENTLE INVITATION ==================== */}
                {stage === "invite" && (
                  <motion.div
                    key="stage-invite"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PURE_FADE}
                    className="flex flex-1 min-h-[320px] sm:min-h-[360px] flex-col items-center justify-center text-center space-y-5 sm:space-y-7 py-3 sm:py-5"
                  >
                    {/* Fixed-size calm breathing glow emblem (self-contained so radial glow never clips) */}
                    <div className="relative flex h-32 w-32 items-center justify-center shrink-0">
                      <span
                        aria-hidden
                        style={{
                          background: radialGlow("153,167,141", 0.30),
                        }}
                        className="pointer-events-none absolute -inset-2 rounded-full mirror-breathe"
                      />
                      <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-emerald-300/25 bg-emerald-500/10 text-emerald-200">
                        <Wind className="h-6 w-6" />
                      </span>
                    </div>

                    <div className="space-y-2.5 max-w-sm">
                      <h2 className="font-serif-soft text-2xl text-zinc-50 leading-snug">
                        Take{" "}
                        {durationSec === 0
                          ? "a quiet moment"
                          : durationSec === 60
                            ? "a quiet minute"
                            : `${Math.round(durationSec / 60)} quiet minutes`}{" "}
                        to settle.
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                        Drop your shoulders and choose whichever feels gentler right now.
                      </p>
                    </div>

                    <div className="flex flex-col items-center gap-3 pt-1 w-full max-w-xs">
                      <div className="grid grid-cols-2 gap-2.5 w-full">
                        <button
                          type="button"
                          onClick={() => handleAcceptInvitation("breathe")}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2.5 text-sm font-medium whitespace-nowrap transition cursor-pointer"
                        >
                          Breathe
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAcceptInvitation("bilateral")}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] px-4 py-2.5 text-sm font-medium text-zinc-200 whitespace-nowrap transition cursor-pointer"
                        >
                          Side-to-side
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(500);
                          setStage("words");
                        }}
                        className="text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer py-1"
                      >
                        Skip · just show calm words
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* ==================== 2. UNHURRIED PREPARE / SETTLE PAUSE ==================== */}
                {stage === "prepare" && (
                  <motion.div
                    key="stage-prepare"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PURE_FADE}
                    className="flex flex-1 min-h-[320px] sm:min-h-[360px] flex-col items-center justify-center text-center space-y-5 sm:space-y-6 py-4 sm:py-7"
                  >
                    {/* Fixed-size warm luminous circle settling in (self-contained glow box) */}
                    <div className="relative flex h-36 w-36 items-center justify-center shrink-0">
                      <motion.span
                        aria-hidden
                        initial={{ opacity: 0.15 }}
                        animate={{ opacity: prepareCountdown !== null ? 0.72 : 0.55 }}
                        transition={{ duration: 1.6, ease: EASE_PEACE }}
                        style={{
                          background: radialGlow("223,201,174", 0.30),
                        }}
                        className="pointer-events-none absolute -inset-2 rounded-full"
                      />
                      <span className="relative flex h-20 w-20 items-center justify-center rounded-full border border-emerald-300/25 bg-emerald-500/[0.07]">
                        <AnimatePresence mode="wait">
                          {prepareCountdown !== null && (
                            <motion.span
                              key={`prep-count-${prepareCountdown}`}
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.35, ease: EASE_PEACE }}
                              className="font-serif-soft text-2xl text-zinc-100 tabular-nums leading-none"
                            >
                              {prepareCountdown}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </span>
                    </div>

                    <div className="space-y-3 max-w-sm">
                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.9, delay: 0.2, ease: EASE_PEACE }}
                        className="font-serif-soft text-xl text-zinc-100 leading-relaxed"
                      >
                        {prepareCountdown !== null
                          ? "Beginning gently..."
                          : "Find a comfortable spot."}
                      </motion.p>
                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.9, delay: 0.75, ease: EASE_PEACE }}
                        className="text-sm text-zinc-400 leading-relaxed"
                      >
                        {anchorMode === "bilateral" || !dimRoom
                          ? "Let your shoulders drop, and let your gaze soften."
                          : "Let your shoulders drop, and gently close your eyes."}
                      </motion.p>
                    </div>

                    <motion.button
                      type="button"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.45, delay: 0.5 }}
                      onClick={() => beginActiveSession(rhythm, anchorMode)}
                      className="text-[11px] text-zinc-500 hover:text-zinc-300 transition cursor-pointer pt-2"
                    >
                      Begin now
                    </motion.button>
                  </motion.div>
                )}

                {/* ==================== 3. SERENE BREATHING OR SLOW BILATERAL GROUNDING ==================== */}
                {stage === "breathe" && (
                  <motion.div
                    key="stage-breathe"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PURE_FADE}
                    className="flex flex-1 min-h-0 sm:min-h-[360px] flex-col items-center justify-between text-center space-y-3 sm:space-y-5 py-1 sm:py-2"
                  >
                    {/* Whisper-quiet Breathe | Bilateral Mode Switcher */}
                    <div
                      role="tablist"
                      aria-label="Grounding anchor"
                      className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-0.5 text-[11px]"
                    >
                      {(
                        [
                          { id: "breathe", label: "Breathe" },
                          { id: "bilateral", label: "Side-to-side" },
                        ] as const
                      ).map((m) => {
                        const selected = anchorMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => {
                              if (anchorMode === m.id) return;
                              sfx.tick(m.id === "bilateral" ? 540 : 480);
                              setAnchorMode(m.id);
                              if (m.id === "bilateral") {
                                audioSanctuary.stopSpeaking();
                                setBilateralSide("left");
                              } else {
                                breathAudio.startSession(soundBed, soundMuted);
                                beginActiveBreathing(rhythmRef.current);
                              }
                            }}
                            className={`rounded-full px-3 py-1 font-medium transition cursor-pointer ${
                              selected
                                ? "bg-zinc-100 text-zinc-950"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>

                    {anchorMode === "bilateral" ? (
                      /* Slow, Soothing Left-Right Grounding Horizon + Tactile Thumb Pads */
                      <div className="w-full max-w-sm flex flex-col items-center justify-center space-y-5 py-2">
                        {/* Gliding Horizon Track */}
                        <div className="relative w-full max-w-[280px] h-28 flex items-center justify-center select-none">
                          {/* Soft horizontal horizon line */}
                          <div
                            aria-hidden
                            className="absolute inset-x-6 h-px bg-white/[0.1]"
                          />

                          {/* Left endpoint halo */}
                          <div
                            aria-hidden
                            className={`absolute left-3 h-10 w-10 rounded-full border transition-all duration-700 ${
                              bilateralSide === "left" && !paused
                                ? "border-emerald-300/45 bg-emerald-400/15 opacity-100"
                                : "border-white/[0.08] bg-white/[0.02] opacity-40"
                            }`}
                          />

                          {/* Right endpoint halo */}
                          <div
                            aria-hidden
                            className={`absolute right-3 h-10 w-10 rounded-full border transition-all duration-700 ${
                              bilateralSide === "right" && !paused
                                ? "border-amber-200/45 bg-amber-300/15 opacity-100"
                                : "border-white/[0.08] bg-white/[0.02] opacity-40"
                            }`}
                          />

                          {/* Gliding Luminous Sanctuary Orb (slow 1.25s soothe) */}
                          <motion.div
                            aria-hidden
                            animate={
                              prefersReducedMotion
                                ? { x: 0, opacity: paused ? 0.3 : 0.85 }
                                : {
                                    x: paused
                                      ? 0
                                      : bilateralSide === "left"
                                        ? -106
                                        : 106,
                                    opacity: paused ? 0.35 : 1,
                                  }
                            }
                            transition={{
                              duration: paused ? 0.45 : 1.18,
                              ease: "easeInOut",
                            }}
                            style={{
                              boxShadow:
                                bilateralSide === "left"
                                  ? "0 0 28px rgba(153, 167, 141, 0.55)"
                                  : "0 0 28px rgba(212, 189, 160, 0.52)",
                            }}
                            className={`relative z-10 h-6 w-6 rounded-full transition-colors duration-700 ${
                              bilateralSide === "left"
                                ? "bg-emerald-200"
                                : "bg-amber-200"
                            }`}
                          />
                        </div>

                        {/* Optional Tactile Left / Right Tap Pads (Seated Butterfly Hug) */}
                        <div className="grid grid-cols-2 gap-3 w-full max-w-[270px]">
                          {(["left", "right"] as const).map((side) => {
                            const active = bilateralSide === side && !paused;
                            const pulsed = bilateralTapPulse === side;
                            return (
                              <button
                                key={side}
                                type="button"
                                onClick={() => handleBilateralTap(side)}
                                aria-label={`Tap ${side}`}
                                className={`rounded-2xl border py-3.5 text-xs font-medium transition-all duration-300 cursor-pointer ${
                                  pulsed || active
                                    ? side === "left"
                                      ? "border-emerald-300/35 bg-emerald-400/12 text-emerald-100"
                                      : "border-amber-200/35 bg-amber-300/12 text-amber-100"
                                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                {side === "left" ? "Left" : "Right"}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                    /* Fixed-Size Sanctuary Orb: Pure Glow & Opacity Shifts (Zero Size Change) */
                    <div className="relative flex h-48 w-48 sm:h-56 sm:w-56 items-center justify-center select-none shrink-0">
                      {/* Soft fading ambient motes */}
                      {FLOATING_MOTES.map((m, idx) => (
                        <span
                          key={idx}
                          aria-hidden
                          className="breath-mote pointer-events-none absolute rounded-full bg-emerald-200/65"
                          style={
                            {
                              left: m.left,
                              top: m.top,
                              width: m.size,
                              height: m.size,
                              "--mote-dx": m.dx,
                              "--mote-dy": m.dy,
                              "--mote-dur": m.dur,
                              "--mote-delay": m.delay,
                              animationPlayState: paused ? "paused" : "running",
                            } as React.CSSProperties
                          }
                        />
                      ))}

                      {/* Fixed-size outer radial breath glow (opacity only!) */}
                      <motion.div
                        aria-hidden
                        animate={{
                          opacity: paused ? 0.16 : currentPhase.glowOpacity,
                        }}
                        transition={{
                          duration: paused ? 0.6 : currentPhase.seconds * BEAT_SEC,
                          ease: "easeInOut",
                        }}
                        style={{
                          background: `radial-gradient(circle closest-side, ${currentPhase.glowColor} 0%, rgba(153,167,141,0.08) 54%, rgba(153,167,141,0) 94%)`,
                        }}
                        className="pointer-events-none absolute -inset-2 rounded-full"
                      />

                      {/* Fixed-size 6-petal lotus silhouette (soft opacity breathing only - zero scale/rotation jump!) */}
                      <motion.div
                        aria-hidden
                        animate={{
                          opacity: paused ? 0.14 : currentPhase.ringOpacity,
                        }}
                        transition={{
                          duration: paused ? 0.6 : currentPhase.seconds * BEAT_SEC,
                          ease: "easeInOut",
                        }}
                        className="pointer-events-none absolute flex h-44 w-44 items-center justify-center"
                      >
                        {LOTUS_PETAL_ANGLES.map((deg) => (
                          <span
                            key={deg}
                            style={{ transform: `rotate(${deg}deg)` }}
                            className="absolute h-40 w-24 rounded-full border border-emerald-300/30 bg-emerald-400/[0.04]"
                          />
                        ))}
                      </motion.div>

                      {/* Fixed-size Inner Sanctuary Circle + Smooth Continuous SVG Phase Progress Ring */}
                      <div className="relative flex h-[164px] w-[164px] items-center justify-center rounded-full border border-emerald-300/20 bg-[var(--bg-surface)]/80 backdrop-blur-md">
                        <svg
                          width={ringSize}
                          height={ringSize}
                          className="pointer-events-none absolute inset-0 -rotate-90"
                        >
                          <circle
                            cx={ringSize / 2}
                            cy={ringSize / 2}
                            r={ringRadius}
                            fill="none"
                            stroke="var(--border-subtle)"
                            strokeWidth={ringStroke}
                          />
                          {!paused && (
                            <motion.circle
                              key={`arc-${rhythmId}-${phaseIdx}-${arcKey}`}
                              cx={ringSize / 2}
                              cy={ringSize / 2}
                              r={ringRadius}
                              fill="none"
                              stroke="rgba(174, 186, 162, 0.8)"
                              strokeWidth={ringStroke}
                              strokeLinecap="round"
                              strokeDasharray={ringCircumference}
                              initial={{ strokeDashoffset: ringCircumference }}
                              animate={{ strokeDashoffset: 0 }}
                              transition={{
                                duration: currentPhase.seconds * BEAT_SEC,
                                ease: "linear",
                              }}
                            />
                          )}
                        </svg>

                        {/* Consistent-size text (pure opacity crossfade, zero scaling!) */}
                        <div className="relative z-10 flex flex-col items-center justify-center px-3">
                          {paused ? (
                            <span className="font-serif-soft text-base text-zinc-300">
                              Paused
                            </span>
                          ) : (
                            <>
                              {!hideNumbers && (
                                <span className="font-serif-soft text-2xl text-zinc-100 tabular-nums leading-none">
                                  {secondsLeft}
                                </span>
                              )}
                              <AnimatePresence mode="wait">
                                <motion.span
                                  key={`${rhythmId}-${cyclesDone}-${phaseIdx}`}
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.45, ease: EASE_PEACE }}
                                  className={`text-sm font-medium text-emerald-200/90 ${
                                    hideNumbers ? "" : "mt-1.5"
                                  }`}
                                >
                                  {currentPhaseCopy.label}
                                </motion.span>
                              </AnimatePresence>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    )}

                    {/* Consistent-size guidance line + quiet progress */}
                    <div className="space-y-3 w-full max-w-sm">
                      <div className="min-h-[24px] flex items-center justify-center">
                        <AnimatePresence mode="wait">
                          <motion.p
                            key={`${anchorMode}-${rhythmId}-${phaseIdx}-${paused ? "p" : "r"}`}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.5, ease: EASE_PEACE }}
                            className="font-serif-soft text-base text-zinc-200/90"
                          >
                            {paused
                              ? "Rest here as long as you need."
                              : anchorMode === "bilateral"
                                ? "Follow the light, or tap left and right to settle."
                                : currentPhase.cue}
                          </motion.p>
                        </AnimatePresence>
                      </div>

                      {durationSec > 0 && (
                        <div className="mx-auto w-36 h-[2px] rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            style={{ width: `${sessionProgressPct}%` }}
                            className="h-full rounded-full bg-emerald-400/70 transition-[width] duration-1000 ease-linear"
                          />
                        </div>
                      )}

                      <div className="text-[11px] text-zinc-500 tabular-nums">
                        {durationSec > 0
                          ? `${formatClock(Math.max(0, durationSec - elapsedSec))} remaining`
                          : cyclesDone > 0
                            ? `${cyclesDone} ${cyclesDone === 1 ? "breath" : "breaths"}`
                            : "No rush"}
                      </div>
                    </div>

                    {/* Minimal Whisper-Quiet Footer (Pause + optional Stereo Tone toggle in Bilateral + Continue) */}
                    <div className="flex items-center justify-center gap-3.5 sm:gap-5 pt-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(paused ? 540 : 440);
                          setPaused((p) => !p);
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                      >
                        {paused ? (
                          <>
                            <Play className="h-3 w-3 shrink-0" /> Resume
                          </>
                        ) : (
                          <>
                            <Pause className="h-3 w-3 shrink-0" /> Pause
                          </>
                        )}
                      </button>

                      {anchorMode === "bilateral" && (
                        <>
                          <span aria-hidden className="text-zinc-700">
                            &middot;
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const nextMuted = !soundMuted;
                              setSoundMuted(nextMuted);
                              soundMutedRef.current = nextMuted;
                              if (!nextMuted) {
                                sfx.bilateralTone(bilateralSide);
                              } else {
                                sfx.tick(420);
                              }
                            }}
                            title="Soft left-right stereo tones (great with headphones)"
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                              !soundMuted
                                ? "text-emerald-300/90 hover:text-emerald-200"
                                : "text-zinc-500 hover:text-zinc-200"
                            }`}
                          >
                            {soundMuted ? (
                              <>
                                <VolumeX className="h-3 w-3 shrink-0" /> Stereo off
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3 w-3 shrink-0" /> Stereo on
                              </>
                            )}
                          </button>
                        </>
                      )}

                      <span aria-hidden className="text-zinc-700">
                        &middot;
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(520);
                          setStage("body");
                        }}
                        className="inline-flex items-center gap-1 whitespace-nowrap text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                      >
                        Continue <ArrowRight className="h-3 w-3 shrink-0" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* ==================== 4. QUIET COMPLETION ==================== */}
                {stage === "complete" && (
                  <motion.div
                    key="stage-complete"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PURE_FADE}
                    className="flex flex-1 min-h-[320px] sm:min-h-[360px] flex-col items-center justify-center text-center space-y-5 sm:space-y-6 py-3 sm:py-5"
                  >
                    <div className="relative flex h-28 w-28 items-center justify-center shrink-0">
                      <span
                        aria-hidden
                        style={{
                          background: radialGlow("153,167,141", 0.32),
                        }}
                        className="pointer-events-none absolute -inset-2 rounded-full"
                      />
                      <span className="relative flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/35 bg-emerald-500/12 text-emerald-200">
                        <Check className="h-6 w-6" />
                      </span>
                    </div>

                    <div className="space-y-2 max-w-sm">
                      <h2 className="font-serif-soft text-2xl text-zinc-50">
                        Notice the quiet you just made.
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                        You gave yourself{" "}
                        {durationSec >= 120
                          ? `${Math.round(durationSec / 60)} calm minutes`
                          : "a full minute"}{" "}
                        of stillness. Good things grow from moments like this.
                      </p>
                    </div>

                    <div className="flex flex-col items-center gap-3 pt-1 w-full max-w-xs">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(540);
                          setStage("body");
                        }}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer"
                      >
                        Continue to body &amp; calm words{" "}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>

                      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-1 text-xs">
                        <button
                          type="button"
                          onClick={handleSaveAsWin}
                          disabled={savingWin || winSaved}
                          className={`inline-flex items-center gap-1 transition cursor-pointer ${
                            winSaved
                              ? "text-emerald-300"
                              : "text-zinc-400 hover:text-zinc-100"
                          }`}
                        >
                          {winSaved ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-300" />
                              Saved to {space === "ourselves" ? "Appreciations" : "Small Wins"}
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3 w-3 text-amber-300/80" />
                              {space === "ourselves" ? "Save to Appreciations" : "Keep moment"}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleContinueLonger}
                          className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" /> Breathe longer
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(520);
                            onClose();
                          }}
                          className="text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ==================== 5. GENTLE BODY RELEASE ==================== */}
                {stage === "body" && (
                  <motion.div
                    key="stage-body"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PURE_FADE}
                    className="flex flex-1 min-h-[320px] sm:min-h-[360px] flex-col justify-center space-y-5 py-2"
                  >
                    <div className="space-y-1 text-center sm:text-left">
                      <h2 className="font-serif-soft text-2xl text-zinc-50 leading-snug">
                        Soften your body
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-400">
                        Tap each area as you let it go, at your own pace.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {BODY_RELEASES.map((item, idx) => {
                        const done = checkedBody.includes(idx);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleBodyRelease(idx)}
                            className={`w-full flex items-center justify-between gap-3.5 rounded-2xl border px-3.5 py-3 text-left transition-all duration-300 cursor-pointer active:scale-[0.99] ${
                              done
                                ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-100"
                                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-200 hover:border-[var(--border-strong)] hover:bg-white/[0.04]"
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <span
                                className={`flex h-11 w-11 items-center justify-center rounded-2xl border shrink-0 transition-colors duration-300 ${
                                  done
                                    ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                                    : "border-[var(--border-subtle)] bg-white/[0.03] text-zinc-300"
                                }`}
                              >
                                <BodyReleaseGlyph id={item.id} released={done} />
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-zinc-100 leading-snug">
                                  {item.title}
                                </div>
                                <div className="text-xs text-zinc-400 leading-snug mt-0.5">
                                  {item.cue}
                                </div>
                              </div>
                            </div>

                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-full border shrink-0 transition-colors duration-300 ${
                                done
                                  ? "border-emerald-400/55 bg-emerald-400/20 text-emerald-200"
                                  : "border-[var(--border-strong)]"
                              }`}
                            >
                              {done && <Check className="h-3 w-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col items-center gap-2 pt-0.5">
                      <div className="flex items-center gap-1.5" aria-hidden>
                        {BODY_RELEASES.map((item, idx) => (
                          <span
                            key={item.id}
                            className={`h-1.5 rounded-full transition-all duration-300 ${
                              checkedBody.includes(idx)
                                ? "w-4 bg-emerald-400/80"
                                : "w-1.5 bg-white/15"
                            }`}
                          />
                        ))}
                      </div>
                      <div className="min-h-[16px] text-center text-xs text-emerald-300/80">
                        {checkedBody.length === BODY_RELEASES.length
                          ? "A little softer already."
                          : ""}
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ==================== 6. WHAT FEELS CLOSEST RIGHT NOW ==================== */}
                {stage === "feeling" && (
                  <motion.div
                    key="stage-feeling"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PURE_FADE}
                    className="flex flex-1 min-h-[320px] sm:min-h-[360px] flex-col justify-center space-y-5 py-2"
                  >
                    <div className="space-y-1 text-center sm:text-left">
                      <h2 className="font-serif-soft text-2xl text-zinc-50 leading-snug">
                        What feels closest right now?
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-400">
                        Pick one for steady words you can borrow.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                      {GROUND_STATES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            sfx.tick(580);
                            setSelectedState(st.id);
                            setStage("words");
                          }}
                          className={`group rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 sm:p-4 text-left transition-all duration-200 cursor-pointer active:scale-[0.98] flex flex-col justify-between gap-3 ${st.hoverRing}`}
                        >
                          <span
                            className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition-transform duration-200 group-hover:scale-[1.04] ${st.iconBg}`}
                          >
                            <FeelingStateGlyph id={st.id} />
                          </span>
                          <div className="space-y-0.5">
                            <div className="text-sm font-medium text-zinc-100 leading-snug">
                              {st.shortLabel}
                            </div>
                            <div className="text-[11px] sm:text-xs text-zinc-400 leading-snug">
                              {st.hint}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* ==================== 7. CALM WORDS ==================== */}
                {stage === "words" && (
                  <motion.div
                    key="stage-words"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PURE_FADE}
                    className="space-y-3 sm:space-y-4"
                  >
                    <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap gap-1.5">
                      {GROUND_STATES.map((st) => {
                        const active = selectedState === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              sfx.tick(520);
                              setSelectedState(st.id);
                            }}
                            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 sm:py-1 text-[11px] border transition cursor-pointer ${
                              active
                                ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200 font-medium"
                                : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2 sm:space-y-2.5">
                      {scripts.map((s, idx) => (
                        <div
                          key={s.label}
                          className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] p-3 sm:p-3.5 space-y-1.5 sm:space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-zinc-500">{s.label}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(idx, s.text)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                            >
                              {copiedIdx === idx ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-300" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> Copy
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-xs sm:text-sm text-zinc-100 leading-relaxed">
                            &ldquo;{s.text}&rdquo;
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Whisper-quiet bridge to next gentle step */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-zinc-500">
                      <span>When you&apos;re ready for the next step:</span>
                      <div className="flex flex-wrap items-center gap-3">
                        <Link
                          href={space === "ourselves" ? "/us/talk?tab=draft" : "/talk?tab=draft"}
                          onClick={() => {
                            sfx.tick(520);
                            onClose();
                          }}
                          className="text-zinc-300 hover:text-zinc-50 underline decoration-dotted underline-offset-4 transition"
                        >
                          Check a draft →
                        </Link>
                        <Link
                          href={space === "ourselves" ? "/us/check-in" : "/check-in"}
                          onClick={() => {
                            sfx.tick(520);
                            onClose();
                          }}
                          className="text-zinc-300 hover:text-zinc-50 underline decoration-dotted underline-offset-4 transition"
                        >
                          Log how I feel →
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Pinned Bottom Action Footer for Body, Feeling & Calm Words (Always Above the Fold) */}
            {stage === "body" && (
              <div className="relative z-20 shrink-0 flex items-center justify-between gap-3 px-5 sm:px-7 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(460);
                    if (durationSec > 0 && elapsedSecRef.current >= durationSec) {
                      elapsedSecRef.current = 0;
                      setElapsedSec(0);
                    }
                    setStage("breathe");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer py-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(540);
                    setStage("feeling");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer"
                >
                  Continue <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {stage === "feeling" && (
              <div className="relative z-20 shrink-0 flex items-center justify-between gap-3 px-5 sm:px-7 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(460);
                    setStage("body");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer py-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(520);
                    onClose();
                  }}
                  className="rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] px-4 py-2 text-xs text-zinc-200 transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            )}

            {stage === "words" && (
              <div className="relative z-20 shrink-0 flex items-center justify-between gap-2 px-5 sm:px-7 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={handleSaveAsWin}
                    disabled={savingWin || winSaved}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-2 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                      winSaved
                        ? "border border-emerald-400/30 bg-emerald-500/12 text-emerald-200"
                        : "border border-[var(--border-strong)] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07]"
                    }`}
                  >
                    {winSaved ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                        <span className="sm:hidden">Saved</span>
                        <span className="hidden sm:inline">
                          Saved to {space === "ourselves" ? "Appreciations" : "Small Wins"}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                        <span className="sm:hidden">
                          {space === "ourselves" ? "Keep" : "Save win"}
                        </span>
                        <span className="hidden sm:inline">
                          {space === "ourselves" ? "Save to Appreciations" : "Save as a Small Win"}
                        </span>
                      </>
                    )}
                  </button>
                  <Link
                    href={space === "ourselves" ? "/us/talk" : "/talk"}
                    onClick={() => {
                      sfx.tick(540);
                      onClose();
                    }}
                    title="Talk it through"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 sm:px-3.5 py-2 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition whitespace-nowrap"
                  >
                    <MessageCircleHeart className="h-3.5 w-3.5 shrink-0" />
                    <span className="sm:hidden">Talk</span>
                    <span className="hidden sm:inline">Talk it through</span>
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(520);
                    onClose();
                  }}
                  className="shrink-0 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
