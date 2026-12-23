"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Music2, Play, Sparkles, Volume2, VolumeX, Waves } from "lucide-react";
import {
  audioSanctuary,
  DEFAULT_AUDIO_PREFS,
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
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return audioSanctuary.subscribe((p, sp) => {
      setPrefs(p);
      setSpeaking(sp);
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const anyActive = prefs.ambientOn || prefs.voiceGuideOn || prefs.sfxOn;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          sfx.tick(540);
        }}
        className={`relative rounded-lg p-1.5 transition cursor-pointer ${
          prefs.ambientOn || prefs.voiceGuideOn
            ? "text-emerald-400 hover:bg-white/[0.06]"
            : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
        }`}
        aria-label="Audio sanctuary controls"
        title="Ambient soundscape, Voice Guide & UI chimes"
      >
        {anyActive ? (
          <Volume2 className="h-3.5 w-3.5" />
        ) : (
          <VolumeX className="h-3.5 w-3.5" />
        )}
        {(prefs.ambientOn || speaking) && (
          <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
        )}
      </button>

      {open && (
        <div
          className={`absolute bottom-full mb-2.5 z-50 w-64 rounded-2xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] p-4 shadow-2xl space-y-4 ${
            align === "right" ? "right-0" : "left-0"
          }`}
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

                <button
                  type="button"
                  onClick={() =>
                    audioSanctuary.speak(
                      "Take a quiet breath. Answer for how you actually feel today.",
                      { force: true }
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                >
                  <Play className="h-3 w-3" />
                  {speaking ? "Speaking..." : "Preview voice"}
                </button>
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
        </div>
      )}
    </div>
  );
}
