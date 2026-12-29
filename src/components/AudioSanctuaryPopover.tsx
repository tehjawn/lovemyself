"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronDown,
  Headphones,
  Music2,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";
import { SpeakButton } from "@/components/SpeakButton";
import { EASE_PEACE, TRANSITION_POPOVER } from "@/lib/motion";
import {
  AMBIENT_SOUNDSCAPES,
  audioSanctuary,
  DEFAULT_AUDIO_PREFS,
  formatVoiceSpeed,
  getAmbientSoundscapeMeta,
  VOICE_SPEED_OPTIONS,
  type AudioSanctuaryPrefs,
  type VoiceId,
} from "@/lib/audioController";
import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/runtime";

const VOICES: { id: VoiceId; label: string; note: string }[] = [
  { id: "af_nicole", label: "Nicole", note: "Soft" },
  { id: "af_bella", label: "Bella", note: "Warm" },
  { id: "af_sky", label: "Sky", note: "Airy" },
  { id: "bf_emma", label: "Emma", note: "British" },
];

export function AudioSanctuaryControl({
  align = "left",
}: {
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [soundPickerOpen, setSoundPickerOpen] = useState(false);
  const [prefs, setPrefs] = useState<AudioSanctuaryPrefs>(DEFAULT_AUDIO_PREFS);
  const [speaking, setSpeaking] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return audioSanctuary.subscribe((p, sp) => {
      setPrefs(p);
      setSpeaking(sp);
    });
  }, []);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const panelWidth = 268;
    const margin = 12;
    const rawLeft = align === "right" ? rect.right - panelWidth : rect.left;
    const left = Math.max(margin, Math.min(window.innerWidth - panelWidth - margin, rawLeft));
    // Open below if triggered from top mobile header; otherwise open upward above sidebar footer
    if (rect.top < 260) {
      setPos({ top: rect.bottom + 10, left });
    } else {
      setPos({ bottom: window.innerHeight - rect.top + 10, left });
    }
  }, [align]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const anyActive = prefs.ambientOn || prefs.voiceGuideOn || prefs.sfxOn;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          sfx.tick(540);
        }}
        className={`relative flex h-8 w-8 sm:h-8 sm:w-8 items-center justify-center rounded-xl transition cursor-pointer ${
          open
            ? "bg-white/[0.08] text-zinc-100"
            : speaking
              ? "text-emerald-300/90 hover:bg-white/[0.06]"
              : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
        }`}
        aria-label="Audio sanctuary controls"
        title="Ambient soundscape, Voice Guide & UI chimes"
      >
        {anyActive ? (
          <Volume2 className="h-4 w-4" />
        ) : (
          <VolumeX className="h-4 w-4" />
        )}
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={panelRef}
                initial={{
                  opacity: 0,
                  scale: 0.96,
                  y: pos.bottom !== undefined ? 6 : -6,
                }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.97,
                  y: pos.bottom !== undefined ? 4 : -4,
                }}
                transition={TRANSITION_POPOVER}
                style={{
                  position: "fixed",
                  left: pos.left,
                  top: pos.top,
                  bottom: pos.bottom,
                  transformOrigin:
                    pos.bottom !== undefined ? "bottom left" : "top right",
                }}
                className="z-[130] w-[268px] rounded-2xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] p-4 shadow-2xl space-y-4"
              >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-100">Sound Sanctuary</span>
            <span className="text-[10px] text-zinc-500">100% offline</span>
          </div>

          {/* 1. Meditative Offline Ambient Soundscapes */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  sfx.tick(520);
                  setSoundPickerOpen((v) => !v);
                }}
                aria-expanded={soundPickerOpen}
                className="group inline-flex items-center gap-1.5 text-left text-xs text-zinc-200 hover:text-zinc-50 transition-colors cursor-pointer min-w-0"
                title="Choose ambient soundscape"
              >
                <Music2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">
                  {prefs.ambientOn
                    ? getAmbientSoundscapeMeta(prefs.ambientSoundscape).label
                    : "Ambient Notes"}
                </span>
                <ChevronDown
                  className={`h-3 w-3 text-zinc-400 group-hover:text-zinc-200 shrink-0 transition-transform ${
                    soundPickerOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextOn = !prefs.ambientOn;
                  audioSanctuary.updatePrefs({ ambientOn: nextOn });
                  sfx.tick(nextOn ? 600 : 420);
                }}
                className={`rounded-full px-2.5 py-0.5 text-[11px] shrink-0 transition cursor-pointer ${
                  prefs.ambientOn
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/35"
                    : "bg-white/[0.05] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {prefs.ambientOn ? "Playing" : "Off"}
              </button>
            </div>

            <AnimatePresence initial={false}>
              {soundPickerOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: EASE_PEACE }}
                  className="overflow-hidden"
                >
                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    {AMBIENT_SOUNDSCAPES.map((scape) => {
                      const active =
                        prefs.ambientOn && prefs.ambientSoundscape === scape.id;
                      const selectedWhileOff =
                        !prefs.ambientOn && prefs.ambientSoundscape === scape.id;
                      return (
                        <button
                          key={scape.id}
                          type="button"
                          onClick={() => {
                            audioSanctuary.updatePrefs({
                              ambientSoundscape: scape.id,
                              ambientOn: true,
                            });
                            sfx.tick(580);
                          }}
                          className={`rounded-xl border px-2.5 py-1.5 text-left transition cursor-pointer ${
                            active
                              ? "border-emerald-400/40 bg-emerald-500/12 text-emerald-100"
                              : selectedWhileOff
                                ? "border-[var(--border-strong)] bg-white/[0.05] text-zinc-200"
                                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]"
                          }`}
                        >
                          <div className="text-[11px] font-medium leading-tight">
                            {scape.label}
                          </div>
                          <div className="text-[10px] opacity-65 mt-0.5 leading-none">
                            {scape.note}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {prefs.ambientSoundscape === "bilateral_drift" && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[10px] text-zinc-400">
                      <Headphones className="h-3 w-3 text-emerald-300/80 shrink-0" />
                      <span>Gentle left-to-right stereo glide (best with headphones)</span>
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {prefs.ambientOn && (
              <div className="flex items-center gap-2.5 pl-5">
                <span className="text-[10px] text-zinc-500">Soft</span>
                <input
                  type="range"
                  min={0.05}
                  max={0.55}
                  step={0.02}
                  value={prefs.ambientVolume}
                  onChange={(e) =>
                    audioSanctuary.updatePrefs({
                      ambientVolume: Number(e.target.value),
                    })
                  }
                  className="mirror-slider flex-1"
                />
              </div>
            )}
          </div>

          {/* 2. Offline Kokoro-82M Feminine Voice Guide */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs text-zinc-200">
                <Waves className="h-3.5 w-3.5 text-amber-300" />
                Voice Guide
              </span>
              {isWebMode() ? (
                <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2 py-0.5 text-[10px] text-zinc-500">
                  Local Mac
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    audioSanctuary.updatePrefs({ voiceGuideOn: !prefs.voiceGuideOn });
                    sfx.tick(540);
                  }}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] transition cursor-pointer ${
                    prefs.voiceGuideOn
                      ? "bg-amber-500/20 text-amber-200 border border-amber-400/35"
                      : "bg-white/[0.05] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {prefs.voiceGuideOn ? "Auto" : "Off"}
                </button>
              )}
            </div>

            {isWebMode() ? (
              <div className="space-y-1.5">
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Soft neural voices (Nicole, Bella, Sky, Emma) run offline when you host this open-source app on your Mac.
                </p>
                <a
                  href="https://github.com/tehjawn/lovemyself#run-fully-offline-on-apple-silicon-mac-full-local-ai-stack"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 transition"
                >
                  Run locally on GitHub <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  {VOICES.map((v) => {
                    const selected = prefs.voiceId === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          audioSanctuary.updatePrefs({ voiceId: v.id });
                          audioSanctuary.speak("Take a slow breath. Notice how you feel.", {
                            force: true,
                            voice: v.id,
                          });
                        }}
                        className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-[11px] transition cursor-pointer ${
                          selected
                            ? "border-zinc-300/40 bg-white/[0.09] text-zinc-100"
                            : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <span>{v.label}</span>
                        <span className="text-[10px] text-zinc-500">{v.note}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Compact Speech Pace Selector */}
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between text-[10px] text-zinc-500">
                    <span>Pace</span>
                    <span className="font-mono text-zinc-300">
                      {formatVoiceSpeed(prefs.voiceSpeed)}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Voice speaking pace"
                    className="grid grid-cols-5 gap-1 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-0.5"
                  >
                    {VOICE_SPEED_OPTIONS.map((spd) => {
                      const active = Math.abs(prefs.voiceSpeed - spd) < 0.02;
                      return (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => {
                            audioSanctuary.updatePrefs({ voiceSpeed: spd });
                            sfx.tick(480 + Math.round((spd - 0.5) * 140));
                          }}
                          aria-pressed={active}
                          className={`rounded-lg py-1 font-mono text-[10px] transition cursor-pointer ${
                            active
                              ? "bg-white/[0.12] text-zinc-50 font-medium"
                              : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                          }`}
                        >
                          {formatVoiceSpeed(spd)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <SpeakButton
                  text="Take a quiet breath. Answer for how you actually feel today."
                  speechKey="audio-sanctuary-preview"
                  label="Preview voice"
                  playingLabel="Stop preview"
                  variant="ghost"
                  className="text-[11px]"
                />
              </>
            )}
          </div>

          {/* 3. Subtle UI Chimes */}
          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
            <span className="inline-flex items-center gap-2 text-xs text-zinc-200">
              <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
              UI Chimes
            </span>
            <button
              type="button"
              onClick={() => {
                const next = !prefs.sfxOn;
                audioSanctuary.updatePrefs({ sfxOn: next });
                if (next) sfx.tick(600);
              }}
              className={`rounded-full px-2.5 py-0.5 text-[11px] transition cursor-pointer ${
                prefs.sfxOn
                  ? "bg-white/[0.1] text-zinc-100"
                  : "bg-white/[0.03] text-zinc-500"
              }`}
            >
              {prefs.sfxOn ? "On" : "Muted"}
            </button>
          </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
