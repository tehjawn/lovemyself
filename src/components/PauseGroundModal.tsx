"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  CloudRain,
  Copy,
  Eye,
  EyeOff,
  MessageCircleHeart,
  MoonStar,
  Music2,
  Pause,
  Play,
  RotateCcw,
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
import {
  breathAudio,
  type BreathPhaseKind,
  type MeditationBedId,
} from "@/lib/breathAudio";
import { createCouplesAppreciation } from "@/lib/couplesStore";
import { getLocalDateKey } from "@/lib/dateUtils";
import {
  EASE_PEACE,
  EASE_SILK,
  SPRING_PILL,
  TRANSITION_BACKDROP,
  TRANSITION_MODAL,
  TRANSITION_TAB,
} from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { isWebMode, webAddWin } from "@/lib/webStore";

type GroundStateId = "heated" | "shutdown" | "misunderstood" | "anxious";
type RhythmId = "calm" | "box" | "rest";
type DurationSec = 60 | 120 | 180 | 0; // 0 = open-ended

interface BreathPhase {
  kind: BreathPhaseKind;
  label: string;
  spokenCue: string;
  cue: string;
  seconds: number;
  orbScale: number;
  lotusScale: number;
  lotusRotate: number;
  glowOpacity: number;
  glowColor: string;
}

interface BreathRhythm {
  id: RhythmId;
  label: string;
  cadence: string;
  hint: string;
  phases: BreathPhase[];
}

const RHYTHMS: BreathRhythm[] = [
  {
    id: "calm",
    label: "Calm",
    cadence: "4-4-6",
    hint: "Longer exhale to steady your heart",
    phases: [
      {
        kind: "inhale",
        label: "Breathe in",
        spokenCue: "Breathe in.",
        cue: "Slowly through your nose, letting your belly soften",
        seconds: 4,
        orbScale: 1.18,
        lotusScale: 1.26,
        lotusRotate: 22,
        glowOpacity: 0.62,
        glowColor: "rgba(153, 167, 141, 0.36)",
      },
      {
        kind: "hold",
        label: "Hold gently",
        spokenCue: "Hold gently.",
        cue: "Float in the quiet top of the breath",
        seconds: 4,
        orbScale: 1.18,
        lotusScale: 1.3,
        lotusRotate: 26,
        glowOpacity: 0.52,
        glowColor: "rgba(223, 201, 174, 0.32)",
      },
      {
        kind: "exhale",
        label: "Breathe out",
        spokenCue: "Breathe out.",
        cue: "Long, unhurried exhale - let your shoulders drop",
        seconds: 6,
        orbScale: 0.9,
        lotusScale: 0.84,
        lotusRotate: 0,
        glowOpacity: 0.24,
        glowColor: "rgba(148, 168, 162, 0.24)",
      },
    ],
  },
  {
    id: "box",
    label: "Box",
    cadence: "4-4-4-4",
    hint: "Even four-part rhythm for grounded clarity",
    phases: [
      {
        kind: "inhale",
        label: "Breathe in",
        spokenCue: "Breathe in.",
        cue: "Steady, unhurried breath in",
        seconds: 4,
        orbScale: 1.18,
        lotusScale: 1.25,
        lotusRotate: 20,
        glowOpacity: 0.6,
        glowColor: "rgba(153, 167, 141, 0.36)",
      },
      {
        kind: "hold",
        label: "Hold softly",
        spokenCue: "Hold gently.",
        cue: "Keep your jaw and hands relaxed",
        seconds: 4,
        orbScale: 1.18,
        lotusScale: 1.28,
        lotusRotate: 24,
        glowOpacity: 0.5,
        glowColor: "rgba(223, 201, 174, 0.32)",
      },
      {
        kind: "exhale",
        label: "Breathe out",
        spokenCue: "Breathe out.",
        cue: "Smooth, gentle release",
        seconds: 4,
        orbScale: 0.9,
        lotusScale: 0.86,
        lotusRotate: 4,
        glowOpacity: 0.24,
        glowColor: "rgba(148, 168, 162, 0.24)",
      },
      {
        kind: "rest",
        label: "Rest empty",
        spokenCue: "Rest softly.",
        cue: "Notice the calm stillness before the next breath",
        seconds: 4,
        orbScale: 0.88,
        lotusScale: 0.82,
        lotusRotate: 0,
        glowOpacity: 0.16,
        glowColor: "rgba(153, 167, 141, 0.16)",
      },
    ],
  },
  {
    id: "rest",
    label: "Deep Rest",
    cadence: "4-7-8",
    hint: "Deep down-regulation for racing thoughts",
    phases: [
      {
        kind: "inhale",
        label: "Breathe in",
        spokenCue: "Breathe in.",
        cue: "Quietly through your nose",
        seconds: 4,
        orbScale: 1.18,
        lotusScale: 1.26,
        lotusRotate: 22,
        glowOpacity: 0.62,
        glowColor: "rgba(153, 167, 141, 0.36)",
      },
      {
        kind: "hold",
        label: "Rest full",
        spokenCue: "Hold gently.",
        cue: "No rush - let everything slow down",
        seconds: 7,
        orbScale: 1.2,
        lotusScale: 1.32,
        lotusRotate: 28,
        glowOpacity: 0.54,
        glowColor: "rgba(223, 201, 174, 0.34)",
      },
      {
        kind: "exhale",
        label: "Slow exhale",
        spokenCue: "Breathe out.",
        cue: "Soft sigh out, letting all tension melt",
        seconds: 8,
        orbScale: 0.88,
        lotusScale: 0.82,
        lotusRotate: 0,
        glowOpacity: 0.2,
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
  { id: "rain_drum", label: "Rain Drum", icon: Music2 },
  { id: "forest", label: "Forest", icon: Trees },
  { id: "rain", label: "Soft Rain", icon: CloudRain },
  { id: "ocean", label: "Ocean", icon: Waves },
  { id: "drone", label: "Warm Drone", icon: Sparkles },
  { id: "quiet", label: "Bells Only", icon: Wind },
];

const PREFETCH_VOICE_CUES = [
  "Breathe in.",
  "Hold gently.",
  "Breathe out.",
  "Rest softly.",
];

const SPACIOUS_WHISPERS = [
  "Soften your shoulders.",
  "Unclench your jaw.",
  "No rush. Just this breath.",
  "You are safe right here.",
];

const FLOATING_MOTES = [
  { left: "18%", top: "24%", size: 4, dx: "9px", dy: "-18px", dur: "8.5s", delay: "0s" },
  { left: "78%", top: "20%", size: 3, dx: "-10px", dy: "-14px", dur: "10.2s", delay: "1.4s" },
  { left: "84%", top: "64%", size: 4, dx: "-8px", dy: "-16px", dur: "9.4s", delay: "0.7s" },
  { left: "16%", top: "70%", size: 3, dx: "11px", dy: "-15px", dur: "11s", delay: "2.1s" },
  { left: "34%", top: "14%", size: 2.5, dx: "6px", dy: "-12px", dur: "9.8s", delay: "3.0s" },
  { left: "66%", top: "80%", size: 3, dx: "-7px", dy: "-16px", dur: "10.6s", delay: "1.8s" },
];

const LOTUS_PETAL_ANGLES = [0, 30, 60, 90, 120, 150];

const BODY_RELEASES = [
  "Drop your shoulders away from your ears",
  "Unclench your jaw and soften your tongue",
  "Rest your hands open and feel both feet on the floor",
];

const GROUND_STATES: {
  id: GroundStateId;
  label: string;
  hint: string;
}[] = [
  { id: "heated", label: "Feeling heated", hint: "Heart racing, urge to react fast" },
  { id: "shutdown", label: "Wanting to shut down", hint: "Going quiet, pulling away" },
  { id: "misunderstood", label: "Feeling misunderstood", hint: "Urge to over-explain or defend" },
  { id: "anxious", label: "Anxious or spiraling", hint: "Mind racing, worst-case loops" },
];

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
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [rhythmId, setRhythmId] = useState<RhythmId>("calm");
  const [durationSec, setDurationSec] = useState<DurationSec>(60);
  const [soundBed, setSoundBed] = useState<MeditationBedId>("rain_drum");
  const [soundMuted, setSoundMuted] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [eyesClosed, setEyesClosed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hideNumbers, setHideNumbers] = useState(false);

  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(RHYTHMS[0].phases[0].seconds);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cyclesDone, setCyclesDone] = useState(0);
  const [sessionDone, setSessionDone] = useState(false);
  const [rippleKey, setRippleKey] = useState(0);

  const [checkedBody, setCheckedBody] = useState<number[]>([]);
  const [selectedState, setSelectedState] = useState<GroundStateId>("heated");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [winSaved, setWinSaved] = useState(false);
  const [savingWin, setSavingWin] = useState(false);

  const phaseRef = useRef(0);
  const cyclesRef = useRef(0);
  const voiceOnRef = useRef(false);
  const soundMutedRef = useRef(false);
  voiceOnRef.current = voiceOn;
  soundMutedRef.current = soundMuted;

  const rhythm = RHYTHMS.find((r) => r.id === rhythmId) ?? RHYTHMS[0];
  const currentPhase = rhythm.phases[phaseIdx] ?? rhythm.phases[0];

  const speakSoftWhisper = useCallback((line: string) => {
    if (!voiceOnRef.current || soundMutedRef.current) return;
    void audioSanctuary.speakGentleCue(line, {
      voice: "af_nicole",
      speed: 0.86,
      volume: 0.7,
      onStart: () => breathAudio.setVoiceDuck(true),
      onEnd: () => breathAudio.setVoiceDuck(false),
    });
  }, []);

  const prefetchVoiceCues = useCallback(() => {
    for (const cue of PREFETCH_VOICE_CUES) {
      audioSanctuary.prefetchGentleCue(cue, "af_nicole", 0.86);
    }
  }, []);

  const resetBreathClock = useCallback(
    (nextRhythm: BreathRhythm, triggerSound = true) => {
      phaseRef.current = 0;
      cyclesRef.current = 0;
      setPhaseIdx(0);
      setSecondsLeft(nextRhythm.phases[0].seconds);
      setElapsedSec(0);
      setCyclesDone(0);
      setSessionDone(false);
      setPaused(false);
      setRippleKey((k) => k + 1);
      if (triggerSound) {
        breathAudio.playBreathPhase(
          nextRhythm.phases[0].kind,
          nextRhythm.phases[0].seconds
        );
      }
    },
    []
  );

  // Start & clean up procedural meditation audio + suspend global felt-piano ambient
  useEffect(() => {
    if (!open) {
      breathAudio.stopSession();
      audioSanctuary.stopSpeaking();
      audioSanctuary.setAmbientSuspended(false);
      return;
    }

    const defaultRhythm = RHYTHMS[0];
    setStep(0);
    setRhythmId("calm");
    setDurationSec(60);
    setCheckedBody([]);
    setCopiedIdx(null);
    setWinSaved(false);
    setSessionDone(false);
    setPaused(false);
    setEyesClosed(false);
    phaseRef.current = 0;
    cyclesRef.current = 0;
    setPhaseIdx(0);
    setSecondsLeft(defaultRhythm.phases[0].seconds);
    setElapsedSec(0);
    setCyclesDone(0);
    setRippleKey((k) => k + 1);

    audioSanctuary.setAmbientSuspended(true);
    breathAudio.startSession(soundBed, soundMuted);
    const openTimer = window.setTimeout(() => {
      breathAudio.playBowl("open");
      breathAudio.playBreathPhase(
        defaultRhythm.phases[0].kind,
        defaultRhythm.phases[0].seconds
      );
    }, 180);

    return () => {
      window.clearTimeout(openTimer);
      breathAudio.stopSession();
      audioSanctuary.stopSpeaking();
      audioSanctuary.setAmbientSuspended(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Pre-synthesize meditation voice cues whenever Voice Guide is turned on
  useEffect(() => {
    if (!open || !voiceOn) return;
    prefetchVoiceCues();
  }, [open, voiceOn, prefetchVoiceCues]);

  // Sync mute & ambient bed changes smoothly
  useEffect(() => {
    if (!open) return;
    breathAudio.setMuted(soundMuted);
    if (soundMuted) audioSanctuary.stopSpeaking();
  }, [open, soundMuted]);

  useEffect(() => {
    if (!open) return;
    breathAudio.setBed(soundBed);
  }, [open, soundBed]);

  // Escape (exits Eyes-Closed first, then closes modal), Space (pause/resume), E (Eyes-Closed)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (eyesClosed) {
          setEyesClosed(false);
          sfx.tick(460);
        } else {
          onClose();
        }
        return;
      }
      const inControl =
        e.target instanceof HTMLButtonElement ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement;
      if (e.code === "Space" && step === 0 && !sessionDone && !inControl) {
        e.preventDefault();
        setPaused((p) => !p);
        return;
      }
      if (
        e.key.toLowerCase() === "e" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        step === 0 &&
        !sessionDone &&
        !inControl
      ) {
        e.preventDefault();
        setEyesClosed((prev) => {
          const next = !prev;
          if (next && !soundMutedRef.current) {
            setVoiceOn(true);
            voiceOnRef.current = true;
            prefetchVoiceCues();
            speakSoftWhisper("Let your eyes soften and close. No rush. Just follow the sound.");
          }
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, step, sessionDone, eyesClosed, prefetchVoiceCues, speakSoftWhisper]);

  // Main breath cadence, soft voice pacing, & session timer on Step 0
  useEffect(() => {
    if (!open || step !== 0 || paused || sessionDone) return;

    const timer = window.setInterval(() => {
      setElapsedSec((prevElapsed) => {
        const nextElapsed = prevElapsed + 1;
        if (durationSec > 0 && nextElapsed >= durationSec) {
          setSessionDone(true);
          setEyesClosed(false);
          breathAudio.playBowl("complete");
          if (voiceOnRef.current && !soundMutedRef.current) {
            window.setTimeout(() => {
              speakSoftWhisper(
                "Take one last quiet moment. Whenever you're ready, gently open your eyes."
              );
            }, 650);
          }
        }
        return nextElapsed;
      });

      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        const nextIdx = (phaseRef.current + 1) % rhythm.phases.length;
        phaseRef.current = nextIdx;
        setPhaseIdx(nextIdx);
        setRippleKey((k) => k + 1);

        let currentCycle = cyclesRef.current;
        if (nextIdx === 0) {
          currentCycle += 1;
          cyclesRef.current = currentCycle;
          setCyclesDone(currentCycle);
          breathAudio.playBowl("cycle");
        }

        const nextPhase = rhythm.phases[nextIdx];
        breathAudio.playBreathPhase(nextPhase.kind, nextPhase.seconds);

        // Thoughtful, non-repetitive voice pacing:
        // Cycles 0-1: speak every phase cue to establish rhythm;
        // Cycles 2+: fade into spacious stillness with occasional gentle grounding whispers.
        if (voiceOnRef.current && !soundMutedRef.current) {
          if (currentCycle < 2) {
            speakSoftWhisper(nextPhase.spokenCue);
          } else if (nextIdx === 0 && currentCycle % 2 === 0) {
            const whisper =
              SPACIOUS_WHISPERS[(Math.floor(currentCycle / 2) - 1) % SPACIOUS_WHISPERS.length];
            speakSoftWhisper(whisper);
          }
        }

        return nextPhase.seconds;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [open, step, paused, sessionDone, durationSec, rhythm, speakSoftWhisper]);

  const handleToggleEyesClosed = () => {
    const next = !eyesClosed;
    setEyesClosed(next);
    sfx.tick(next ? 460 : 540);
    if (next && !soundMuted) {
      setVoiceOn(true);
      voiceOnRef.current = true;
      prefetchVoiceCues();
      speakSoftWhisper("Let your eyes soften and close. No rush. Just follow the sound.");
    }
  };

  const handleToggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    voiceOnRef.current = next;
    sfx.tick(next ? 560 : 440);
    if (next) {
      setSoundMuted(false);
      soundMutedRef.current = false;
      prefetchVoiceCues();
      speakSoftWhisper("Soft voice guidance is on. Breathe at your own pace.");
    } else {
      audioSanctuary.stopSpeaking();
      breathAudio.setVoiceDuck(false);
    }
  };

  const handleSelectRhythm = (nextId: RhythmId) => {
    if (nextId === rhythmId) return;
    const nextRhythm = RHYTHMS.find((r) => r.id === nextId) ?? RHYTHMS[0];
    setRhythmId(nextId);
    sfx.tick(520);
    resetBreathClock(nextRhythm, true);
  };

  const handleSelectDuration = (sec: DurationSec) => {
    setDurationSec(sec);
    setSessionDone(false);
    setElapsedSec(0);
    sfx.tick(500);
  };

  const handleContinueBreathing = () => {
    setDurationSec(0);
    setSessionDone(false);
    setPaused(false);
    setRippleKey((k) => k + 1);
    breathAudio.playBowl("open");
    breathAudio.playBreathPhase(currentPhase.kind, currentPhase.seconds);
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

      if (space === "ourselves") {
        await createCouplesAppreciation({
          author: "together",
          title: "Paused and grounded before reacting",
          note: `Took a ${minutesLabel} breath meditation and chose steadier words in a tender moment.`,
          sticker: "cloud",
          entryDate: localDate,
        });
      } else if (isWebMode()) {
        webAddWin({
          title: "Paused for a quiet breathing reset",
          note: `Gave myself a ${minutesLabel} meditation to steady my nervous system.`,
          sticker: "cloud",
          winDate: localDate,
        });
      } else {
        await fetch("/api/wins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Paused for a quiet breathing reset",
            note: `Gave myself a ${minutesLabel} meditation to steady my nervous system.`,
            sticker: "cloud",
            winDate: localDate,
          }),
        });
      }
      setWinSaved(true);
      sfx.chime();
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

  // Continuous SVG progress ring dimensions
  const ringSize = 148;
  const ringStroke = 2.5;
  const ringRadius = (ringSize - ringStroke * 2) / 2;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const sessionProgressPct =
    durationSec > 0 ? Math.min(100, (elapsedSec / durationSec) * 100) : 0;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Take a Breath Meditation"
        >
          {/* Deep, calm meditative vignette backdrop */}
          <motion.button
            type="button"
            aria-label="Close Take a Breath"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={TRANSITION_BACKDROP}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-xl cursor-default"
          />

          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{
              opacity: eyesClosed ? 0.15 : 1,
              y: 0,
              scale: eyesClosed ? 0.985 : 1,
            }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={TRANSITION_MODAL}
            className="relative z-10 my-auto w-full max-w-xl rounded-[28px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-7 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.65)] overflow-hidden"
          >
            {/* Subtle breath-synced ambient room glow inside the sanctuary card */}
            <motion.div
              aria-hidden
              animate={{
                opacity: step === 0 && !paused ? currentPhase.glowOpacity * 0.55 : 0.22,
                scale: step === 0 && !paused ? currentPhase.orbScale : 1,
              }}
              transition={{
                duration: paused ? 0.5 : currentPhase.seconds,
                ease: "easeInOut",
              }}
              style={{
                background: `radial-gradient(circle at 50% 42%, ${currentPhase.glowColor} 0%, transparent 66%)`,
              }}
              className="pointer-events-none absolute inset-0"
            />

            {/* Header: Title + Voice Guide + Audio Mute + Close */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-300 shrink-0">
                  <Wind className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-zinc-100 leading-tight">
                    Take a Breath
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">
                    {step === 0
                      ? sessionDone
                        ? "Stillness complete"
                        : rhythm.hint
                      : step === 1
                        ? "Soften tension in your body"
                        : "Calm, grounded words ready to borrow"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {step === 0 && !sessionDone && (
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    aria-pressed={voiceOn && !soundMuted}
                    title={
                      voiceOn && !soundMuted
                        ? "Soft voice guidance is on"
                        : "Turn on soft spoken breath guidance"
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                      voiceOn && !soundMuted
                        ? "border-emerald-400/35 bg-emerald-500/14 text-emerald-200"
                        : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                    }`}
                  >
                    <AudioLines className="h-3.5 w-3.5" />
                    <span>{voiceOn && !soundMuted ? "Voice on" : "Voice"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSoundMuted((m) => !m);
                    sfx.tick(soundMuted ? 560 : 420);
                  }}
                  aria-label={soundMuted ? "Unmute meditation sound" : "Mute meditation sound"}
                  title={soundMuted ? "Unmute soundscape & bowls" : "Mute soundscape & bowls"}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  {soundMuted ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-emerald-300/90" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Quiet 3-Stage Mode Switcher: Breathe · Body · Calm Words */}
            <div className="relative z-10 flex items-center justify-center pt-4">
              <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs">
                {(
                  [
                    { id: 0 as const, label: "Breathe" },
                    { id: 1 as const, label: "Body" },
                    { id: 2 as const, label: "Calm Words" },
                  ] as const
                ).map((item) => {
                  const active = step === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        sfx.tick(520);
                        setStep(item.id);
                      }}
                      className={`relative rounded-full px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="breath-modal-stage-pill"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-full bg-zinc-100"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Main Sanctuary Stage */}
            <div className="relative z-10 pt-5 min-h-[415px] flex flex-col justify-between">
              <AnimatePresence mode="wait">
                {/* ==================== STAGE 0: MINI-MEDITATION SANCTUARY ==================== */}
                {step === 0 && !sessionDone && (
                  <motion.div
                    key="pause-breath"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={TRANSITION_TAB}
                    className="flex flex-col items-center text-center space-y-5"
                  >
                    {/* Compact Rhythm + Duration Bar */}
                    <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
                      <div className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5">
                        {RHYTHMS.map((r) => {
                          const active = r.id === rhythmId;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => handleSelectRhythm(r.id)}
                              className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
                                active
                                  ? "bg-white/[0.1] text-zinc-100 font-medium"
                                  : "text-zinc-500 hover:text-zinc-200"
                              }`}
                            >
                              {r.label} <span className="opacity-70">{r.cadence}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5">
                        {DURATIONS.map((d) => {
                          const active = d.sec === durationSec;
                          return (
                            <button
                              key={d.label}
                              type="button"
                              onClick={() => handleSelectDuration(d.sec)}
                              className={`rounded-full px-2 py-1 transition cursor-pointer ${
                                active
                                  ? "bg-emerald-500/18 text-emerald-200 font-medium"
                                  : "text-zinc-500 hover:text-zinc-200"
                              }`}
                            >
                              {d.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Multi-Layered Blooming Lotus Orb + Continuous SVG Phase Arc + Ripple */}
                    <div className="relative flex h-56 w-56 items-center justify-center select-none">
                      {/* Drifting calm ambient motes */}
                      {FLOATING_MOTES.map((m, idx) => (
                        <span
                          key={idx}
                          aria-hidden
                          className="breath-mote pointer-events-none absolute rounded-full bg-emerald-200/70"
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

                      {/* Expanding still-water ripple on phase transitions */}
                      <AnimatePresence>
                        <motion.span
                          key={`ripple-${rippleKey}`}
                          aria-hidden
                          initial={{ scale: 0.82, opacity: 0.34 }}
                          animate={{ scale: 1.62, opacity: 0 }}
                          transition={{ duration: 2.5, ease: EASE_PEACE }}
                          className="pointer-events-none absolute h-36 w-36 rounded-full border border-emerald-300/35"
                        />
                      </AnimatePresence>

                      {/* Warm radial aura behind lotus */}
                      <motion.div
                        aria-hidden
                        animate={{
                          scale: paused ? 1 : currentPhase.lotusScale,
                          opacity: paused ? 0.25 : currentPhase.glowOpacity,
                        }}
                        transition={{
                          duration: paused ? 0.45 : currentPhase.seconds,
                          ease: "easeInOut",
                        }}
                        style={{
                          background: `radial-gradient(circle, ${currentPhase.glowColor} 0%, rgba(153,167,141,0.10) 46%, transparent 72%)`,
                        }}
                        className="pointer-events-none absolute h-56 w-56 rounded-full"
                      />

                      {/* 6-Petal Overlapping Geometric Lotus */}
                      <motion.div
                        aria-hidden
                        animate={{
                          scale: paused ? 0.96 : currentPhase.lotusScale,
                          rotate: paused ? 0 : currentPhase.lotusRotate,
                        }}
                        transition={{
                          duration: paused ? 0.5 : currentPhase.seconds,
                          ease: "easeInOut",
                        }}
                        className="pointer-events-none absolute flex h-40 w-40 items-center justify-center"
                      >
                        {LOTUS_PETAL_ANGLES.map((deg) => (
                          <span
                            key={deg}
                            style={{ transform: `rotate(${deg}deg)` }}
                            className="absolute h-36 w-20 rounded-full border border-emerald-300/18 bg-emerald-400/[0.045]"
                          />
                        ))}
                      </motion.div>

                      {/* Inner Sanctuary Core + Smooth Continuous SVG Phase Progress Ring */}
                      <motion.div
                        animate={{ scale: paused ? 0.98 : currentPhase.orbScale }}
                        transition={{
                          duration: paused ? 0.45 : currentPhase.seconds,
                          ease: "easeInOut",
                        }}
                        className="relative flex h-[148px] w-[148px] items-center justify-center rounded-full border border-emerald-300/25 bg-[var(--bg-surface)]/80 backdrop-blur-md shadow-[0_0_40px_-8px_rgba(153,167,141,0.28)]"
                      >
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
                              key={`arc-${rhythmId}-${phaseIdx}-${rippleKey}`}
                              cx={ringSize / 2}
                              cy={ringSize / 2}
                              r={ringRadius}
                              fill="none"
                              stroke="rgba(174, 186, 162, 0.85)"
                              strokeWidth={ringStroke}
                              strokeLinecap="round"
                              strokeDasharray={ringCircumference}
                              initial={{ strokeDashoffset: ringCircumference }}
                              animate={{ strokeDashoffset: 0 }}
                              transition={{
                                duration: currentPhase.seconds,
                                ease: "linear",
                              }}
                            />
                          )}
                        </svg>

                        <div className="relative z-10 flex flex-col items-center justify-center px-3">
                          {paused ? (
                            <>
                              <span className="font-serif-soft text-lg text-zinc-200">
                                Paused
                              </span>
                              <span className="text-[11px] text-zinc-500 mt-0.5">
                                Take your time
                              </span>
                            </>
                          ) : (
                            <>
                              {!hideNumbers && (
                                <span className="font-serif-soft text-3xl text-zinc-50 tabular-nums leading-none">
                                  {secondsLeft}
                                </span>
                              )}
                              <AnimatePresence mode="wait">
                                <motion.span
                                  key={`${rhythmId}-${phaseIdx}`}
                                  initial={{ opacity: 0, y: 3 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -3 }}
                                  transition={{ duration: 0.34, ease: EASE_SILK }}
                                  className={`font-medium text-emerald-200 ${
                                    hideNumbers
                                      ? "font-serif-soft text-lg"
                                      : "text-xs mt-1.5"
                                  }`}
                                >
                                  {currentPhase.label}
                                </motion.span>
                              </AnimatePresence>
                            </>
                          )}
                        </div>
                      </motion.div>
                    </div>

                    {/* Crossfading Calm Guidance Cue + Session Progress */}
                    <div className="space-y-2.5 w-full max-w-md">
                      <div className="min-h-[24px] flex items-center justify-center">
                        <AnimatePresence mode="wait">
                          <motion.p
                            key={`${rhythmId}-${phaseIdx}-${paused ? "p" : "r"}`}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.38, ease: EASE_PEACE }}
                            className="font-serif-soft text-base text-zinc-200"
                          >
                            {paused
                              ? "Rest here as long as you need."
                              : currentPhase.cue}
                          </motion.p>
                        </AnimatePresence>
                      </div>

                      {durationSec > 0 && (
                        <div className="mx-auto w-44 h-[3px] rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            style={{ width: `${sessionProgressPct}%` }}
                            className="h-full rounded-full bg-emerald-400/75 transition-[width] duration-1000 ease-linear"
                          />
                        </div>
                      )}

                      <div className="text-[11px] text-zinc-500 tabular-nums">
                        {cyclesDone > 0
                          ? `${cyclesDone} ${cyclesDone === 1 ? "breath" : "breaths"} completed`
                          : "No rush - follow the light"}
                        {durationSec > 0
                          ? ` · ${formatClock(Math.max(0, durationSec - elapsedSec))} left`
                          : " · Open session"}
                      </div>
                    </div>

                    {/* Nature & Melody Soundbeds + Gentle Controls Footer */}
                    <div className="w-full space-y-3 pt-2 border-t border-[var(--border-subtle)]">
                      <div className="mx-auto grid max-w-md grid-cols-2 sm:grid-cols-3 gap-1.5">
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
                                sfx.tick(510);
                              }}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                                active
                                  ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]"
                              }`}
                            >
                              <Icon className="h-3 w-3 shrink-0" />
                              <span className="truncate">{bed.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleToggleEyesClosed}
                            title="Dim the screen and follow soft audio cues with your eyes closed (E)"
                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.15] px-3 py-1.5 text-xs text-emerald-200 transition cursor-pointer"
                          >
                            <MoonStar className="h-3.5 w-3.5" />
                            Eyes closed
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              sfx.tick(paused ? 540 : 440);
                              setPaused((p) => !p);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.07] px-3 py-1.5 text-xs text-zinc-300 transition cursor-pointer"
                          >
                            {paused ? (
                              <>
                                <Play className="h-3 w-3" /> Resume
                              </>
                            ) : (
                              <>
                                <Pause className="h-3 w-3" /> Pause
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              sfx.tick(500);
                              setHideNumbers((v) => !v);
                            }}
                            title={
                              hideNumbers
                                ? "Show breath countdown"
                                : "Hide countdown for pure visual breathing"
                            }
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                          >
                            {hideNumbers ? (
                              <>
                                <Eye className="h-3 w-3" /> Numbers
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3 w-3" /> Quiet dial
                              </>
                            )}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(560);
                            setStep(1);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer"
                        >
                          {cyclesDone >= 1 ? "I'm steadier · next" : "Body & words"}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ==================== STAGE 0 COMPLETE: STILLNESS CELEBRATION ==================== */}
                {step === 0 && sessionDone && (
                  <motion.div
                    key="pause-complete"
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.48, ease: EASE_PEACE }}
                    className="flex flex-col items-center text-center justify-center space-y-6 py-8"
                  >
                    <div className="relative flex h-24 w-24 items-center justify-center">
                      <span
                        aria-hidden
                        style={{
                          background:
                            "radial-gradient(circle, rgba(153,167,141,0.36) 0%, rgba(223,201,174,0.14) 50%, transparent 72%)",
                        }}
                        className="pointer-events-none absolute -inset-8 rounded-full"
                      />
                      <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-emerald-400/35 bg-emerald-500/15 text-emerald-200">
                        <Check className="h-7 w-7" />
                      </span>
                    </div>

                    <div className="space-y-2 max-w-md">
                      <h2 className="font-serif-soft text-2xl text-zinc-50">
                        Notice the quiet you just made.
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                        You gave yourself{" "}
                        {durationSec >= 120
                          ? `${Math.round(durationSec / 60)} calm minutes`
                          : "a full minute"}{" "}
                        of stillness
                        {cyclesDone > 0
                          ? ` across ${cyclesDone} slow ${cyclesDone === 1 ? "breath" : "breaths"}`
                          : ""}
                        . Good things grow from moments like this.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={handleSaveAsWin}
                        disabled={savingWin || winSaved}
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition cursor-pointer ${
                          winSaved
                            ? "border border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                            : "bg-zinc-100 text-zinc-950 hover:bg-white"
                        }`}
                      >
                        {winSaved ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-300" /> Saved to{" "}
                            {space === "ourselves" ? "Appreciations" : "Small Wins"}
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" /> Save as a{" "}
                            {space === "ourselves" ? "Win" : "Small Win"}
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleContinueBreathing}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-4 py-2 text-xs text-zinc-200 transition cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Keep breathing
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(540);
                          setStep(1);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
                      >
                        Body &amp; words <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* ==================== STAGE 1: BODY RELEASE & STATE PICKER ==================== */}
                {step === 1 && (
                  <motion.div
                    key="pause-body"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={TRANSITION_TAB}
                    className="space-y-6"
                  >
                    <div className="space-y-2.5">
                      <div className="text-xs text-zinc-500">
                        Gentle body release (tap as you soften each area)
                      </div>
                      <div className="space-y-2">
                        {BODY_RELEASES.map((cue, idx) => {
                          const done = checkedBody.includes(idx);
                          return (
                            <button
                              key={cue}
                              type="button"
                              onClick={() => toggleBodyRelease(idx)}
                              className={`w-full flex items-center gap-3 rounded-2xl border px-4 py-3 text-left text-xs transition cursor-pointer ${
                                done
                                  ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100"
                                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:border-[var(--border-strong)]"
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-full border shrink-0 transition ${
                                  done
                                    ? "border-emerald-400/50 bg-emerald-400/20 text-emerald-200"
                                    : "border-[var(--border-strong)]"
                                }`}
                              >
                                {done && <Check className="h-3 w-3" />}
                              </span>
                              <span>{cue}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-xs text-zinc-500">
                        What feels closest right now? (tailors calm words for you)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {GROUND_STATES.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              sfx.tick(580);
                              setSelectedState(st.id);
                              setStep(2);
                            }}
                            className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] hover:border-[var(--border-strong)] px-3.5 py-3 text-left transition cursor-pointer"
                          >
                            <div className="text-xs font-medium text-zinc-100">
                              {st.label}
                            </div>
                            <div className="text-[11px] text-zinc-500 mt-0.5">
                              {st.hint}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(460);
                          setStep(0);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" /> Back to breath
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(540);
                          setStep(2);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-zinc-50 transition cursor-pointer"
                      >
                        Calm words <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* ==================== STAGE 2: CALM WORDS + SAVE WIN ==================== */}
                {step === 2 && (
                  <motion.div
                    key="pause-scripts"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={TRANSITION_TAB}
                    className="space-y-4"
                  >
                    <div className="flex flex-wrap gap-1.5">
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
                            className={`rounded-full px-3 py-1 text-[11px] border transition cursor-pointer ${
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

                    <div className="space-y-2.5">
                      {scripts.map((s, idx) => (
                        <div
                          key={s.label}
                          className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-zinc-500">{s.label}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(idx, s.text)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.06] transition cursor-pointer"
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

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSaveAsWin}
                          disabled={savingWin || winSaved}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                            winSaved
                              ? "border border-emerald-400/30 bg-emerald-500/12 text-emerald-200"
                              : "border border-[var(--border-strong)] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07]"
                          }`}
                        >
                          {winSaved ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-300" /> Saved to{" "}
                              {space === "ourselves" ? "Appreciations" : "Small Wins"}
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Save as a{" "}
                              {space === "ourselves" ? "Win" : "Small Win"}
                            </>
                          )}
                        </button>
                        <Link
                          href={space === "ourselves" ? "/us/talk" : "/talk"}
                          onClick={() => {
                            sfx.tick(540);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3.5 py-2 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition"
                        >
                          <MessageCircleHeart className="h-3.5 w-3.5" /> Talk it through
                        </Link>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(520);
                          onClose();
                        }}
                        className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          {/* ==================== EYES-CLOSED ULTRA-DIM SANCTUARY VEIL ==================== */}
          <AnimatePresence>
            {eyesClosed && step === 0 && !sessionDone && (
              <motion.div
                key="eyes-closed-veil"
                role="button"
                tabIndex={0}
                aria-label="Eyes closed sanctuary - tap or press Escape to return"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.72, ease: EASE_PEACE }}
                onClick={() => {
                  setEyesClosed(false);
                  sfx.tick(460);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setEyesClosed(false);
                    sfx.tick(460);
                  }
                }}
                className="fixed inset-0 z-[150] flex flex-col items-center justify-center bg-[#0c0b09]/95 backdrop-blur-2xl cursor-pointer select-none px-6"
              >
                {/* Ultra-soft candlelit breathing halo safe for closed eyes in a dark room */}
                <div className="relative flex h-64 w-64 items-center justify-center">
                  <motion.div
                    aria-hidden
                    animate={{
                      scale: paused ? 0.96 : currentPhase.lotusScale * 1.08,
                      opacity: paused ? 0.14 : currentPhase.glowOpacity * 0.48,
                    }}
                    transition={{
                      duration: paused ? 0.6 : currentPhase.seconds,
                      ease: "easeInOut",
                    }}
                    style={{
                      background: `radial-gradient(circle, ${currentPhase.glowColor} 0%, rgba(153,167,141,0.06) 48%, transparent 72%)`,
                    }}
                    className="pointer-events-none absolute h-72 w-72 rounded-full"
                  />
                  <motion.div
                    aria-hidden
                    animate={{
                      scale: paused ? 0.94 : currentPhase.orbScale,
                      opacity: paused ? 0.2 : 0.45,
                    }}
                    transition={{
                      duration: paused ? 0.6 : currentPhase.seconds,
                      ease: "easeInOut",
                    }}
                    className="h-24 w-24 rounded-full border border-emerald-300/20 bg-emerald-400/[0.04]"
                  />
                </div>

                <div className="mt-8 text-center space-y-2">
                  <p className="font-serif-soft text-lg text-[#d8d0c4]/65">
                    Rest your eyes. Just follow the sound.
                  </p>
                  <p className="text-[11px] text-[#998e82]/60 tabular-nums">
                    {durationSec > 0
                      ? `${formatClock(Math.max(0, durationSec - elapsedSec))} remaining · `
                      : ""}
                    Tap anywhere or press Esc to return
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>
  );
}
