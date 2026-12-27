"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Music2, Sparkles, Volume2, VolumeX, Waves } from "lucide-react";
import { SpeakButton } from "@/components/SpeakButton";
import { TRANSITION_POPOVER } from "@/lib/motion";
import {
  audioSanctuary,
  DEFAULT_AUDIO_PREFS,
  formatVoiceSpeed,
  VOICE_SPEED_OPTIONS,
  type AudioSanctuaryPrefs,
  type VoiceId,
} from "@/lib/audioController";
import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/webStore";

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
    const panelWidth = 256;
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
          prefs.ambientOn || prefs.voiceGuideOn
            ? "text-emerald-400 hover:bg-white/[0.06]"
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
        {(prefs.ambientOn || speaking) && (
          <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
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
                className="z-[90] w-64 rounded-2xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] p-4 shadow-2xl space-y-4"
              >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-100">Sound Sanctuary</span>
            <span className="text-[10px] text-zinc-500">100% offline</span>
          </div>

          {/* 1. Meditative Sparse Ambient Soundscape */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs text-zinc-200">
                <Music2 className="h-3.5 w-3.5 text-emerald-400" />
                Ambient Notes
              </span>
              <button
                type="button"
                onClick={() => {
                  audioSanctuary.updatePrefs({ ambientOn: !prefs.ambientOn });
                  sfx.tick(prefs.ambientOn ? 420 : 600);
                }}
                className={`rounded-full px-2.5 py-0.5 text-[11px] transition cursor-pointer ${
                  prefs.ambientOn
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/35"
                    : "bg-white/[0.05] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {prefs.ambientOn ? "Playing" : "Off"}
              </button>
            </div>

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
