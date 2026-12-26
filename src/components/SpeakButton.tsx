"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, Loader2, Square, Volume2 } from "lucide-react";
import {
  audioSanctuary,
  makeSpeechKey,
  type SpeechStatus,
} from "@/lib/audioController";
import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/webStore";

export type SpeakButtonVariant = "pill" | "ghost" | "subtle";

/**
 * Unified calm TTS trigger button with clear feedback across all states:
 * - idle: calm "Listen" / "Read aloud" button
 * - loading: soft spinner + subdued "Preparing..." while Kokoro synthesizes (tap to cancel)
 * - playing: subtle sage highlight + "Stop" toggle while audio plays
 * - error: brief soft amber notice ("Voice unavailable") that auto-clears after ~3s
 */
export function SpeakButton({
  text,
  speechKey,
  label = "Listen",
  loadingLabel = "Preparing...",
  playingLabel = "Stop",
  variant = "pill",
  className = "",
  title,
}: {
  text: string;
  speechKey?: string;
  label?: string;
  loadingLabel?: string;
  playingLabel?: string;
  variant?: SpeakButtonVariant;
  className?: string;
  title?: string;
}) {
  const [status, setStatus] = useState<SpeechStatus>(() =>
    audioSanctuary.getSpeechStatus()
  );

  useEffect(() => {
    return audioSanctuary.subscribeSpeechStatus(setStatus);
  }, []);

  if (isWebMode()) return null;

  const resolvedKey = speechKey || makeSpeechKey(text);
  const isThis = status.activeKey === resolvedKey;
  const isLoading = isThis && status.phase === "loading";
  const isPlaying = isThis && status.phase === "playing";
  const isError = isThis && status.phase === "error";

  const handleClick = () => {
    if (isLoading || isPlaying) {
      sfx.tick(420);
      audioSanctuary.stopSpeaking();
      return;
    }
    sfx.tick(540);
    void audioSanctuary.speak(text, { force: true, key: resolvedKey });
  };

  const baseClasses =
    variant === "pill"
      ? "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs transition cursor-pointer"
      : variant === "subtle"
        ? "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] transition cursor-pointer"
        : "inline-flex items-center gap-1.5 text-xs transition cursor-pointer";

  const stateClasses = isPlaying
    ? variant === "pill"
      ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/18"
      : variant === "subtle"
        ? "bg-emerald-500/15 text-emerald-200"
        : "text-emerald-300 hover:text-emerald-200"
    : isLoading
      ? variant === "pill"
        ? "border-[var(--border-subtle)] bg-white/[0.04] text-zinc-400"
        : variant === "subtle"
          ? "bg-white/[0.04] text-zinc-400"
          : "text-zinc-400"
      : isError
        ? variant === "pill"
          ? "border-amber-400/30 bg-amber-500/10 text-amber-200"
          : variant === "subtle"
            ? "bg-amber-500/10 text-amber-200"
            : "text-amber-300"
        : variant === "pill"
          ? "border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] text-zinc-300 hover:text-zinc-100"
          : variant === "subtle"
            ? "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]"
            : "text-zinc-400 hover:text-zinc-100";

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-busy={isLoading}
      title={
        isLoading
          ? "Preparing voice locally (click to cancel)"
          : isPlaying
            ? "Stop reading aloud"
            : isError
              ? status.error || "Voice unavailable right now"
              : title || "Listen softly"
      }
      className={`${baseClasses} ${stateClasses} ${className}`.trim()}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400 shrink-0" />
          <span>{loadingLabel}</span>
        </>
      ) : isPlaying ? (
        <>
          <Square className="h-2.5 w-2.5 fill-current shrink-0" />
          <span>{playingLabel}</span>
        </>
      ) : isError ? (
        <>
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Voice unavailable</span>
        </>
      ) : (
        <>
          <Volume2 className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
