"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Keyboard, Pointer } from "lucide-react";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { normalizeForTyping } from "../threadAdapter";
import type { ScenarioChoice } from "../types";

export type TypingSubStyle = "guided" | "pick_first";

interface ScenarioTypingComposerProps {
  /** Unique key per scenario turn so typing state resets cleanly */
  turnKey: string;
  choices: ScenarioChoice[];
  isTextFormat: boolean;
  onCompleteChoice: (
    choice: ScenarioChoice,
    stats: { wpm: number; accuracy: number }
  ) => void;
}

/** Characters that automatically glide through so punctuation never breaks typing flow */
function isAutoGlideChar(ch: string): boolean {
  return !/[a-zA-Z0-9 ]/.test(ch);
}

function advanceWithGlide(
  text: string,
  fromIndex: number
): { nextIndex: number; skipped: Set<string> } {
  let idx = fromIndex;
  const skipped = new Set<string>();
  let skippedDash = false;

  while (idx < text.length && isAutoGlideChar(text[idx])) {
    const c = text[idx];
    skipped.add(c);
    if (c === "-") skippedDash = true;
    idx++;
  }

  if (
    skippedDash &&
    fromIndex > 0 &&
    text[fromIndex - 1] === " " &&
    idx < text.length &&
    text[idx] === " "
  ) {
    skipped.add(" ");
    idx++;
    while (idx < text.length && isAutoGlideChar(text[idx])) {
      skipped.add(text[idx]);
      idx++;
    }
  }

  return { nextIndex: idx, skipped };
}

export function ScenarioTypingComposer({
  turnKey,
  choices,
  isTextFormat,
  onCompleteChoice,
}: ScenarioTypingComposerProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const groundedChoice = useMemo(
    () => choices.find((c) => c.quality === "grounded") ?? choices[0],
    [choices]
  );

  const [subStyle, setSubStyle] = useState<TypingSubStyle>("guided");
  const [pickedToType, setPickedToType] = useState<ScenarioChoice | null>(null);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [pickHint, setPickHint] = useState<string | null>(null);

  const activeChoice = subStyle === "guided" ? groundedChoice : pickedToType;
  const targetText = useMemo(
    () => (activeChoice ? normalizeForTyping(activeChoice.label) : ""),
    [activeChoice]
  );

  const [typedIndex, setTypedIndex] = useState(0);
  const [mistypedChar, setMistypedChar] = useState<{
    index: number;
    wrongKey: string;
  } | null>(null);
  const [missNudgeKey, setMissNudgeKey] = useState(0);
  const [wpm, setWpm] = useState(0);
  const [accuracy, setAccuracy] = useState(100);
  const [mobileFocused, setMobileFocused] = useState(false);

  const justSkippedRef = useRef<Set<string>>(new Set());
  const startAtRef = useRef<number | null>(null);
  const correctCharsRef = useRef(0);
  const attemptCharsRef = useRef(0);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const sentRef = useRef(false);

  // Pre-warm audio buffers so the very first keystroke has zero lag
  useEffect(() => {
    sfx.warmUp();
  }, []);

  // Reset cleanly on every new turn or when targetText changes
  useEffect(() => {
    sentRef.current = false;
    setPickedToType(null);
    setDismissedIds([]);
    setPickHint(null);
  }, [turnKey]);

  useEffect(() => {
    sentRef.current = false;
    startAtRef.current = null;
    correctCharsRef.current = 0;
    attemptCharsRef.current = 0;
    setMistypedChar(null);
    setWpm(0);
    setAccuracy(100);

    if (!targetText) {
      setTypedIndex(0);
      justSkippedRef.current = new Set();
      return;
    }

    const { nextIndex, skipped } = advanceWithGlide(targetText, 0);
    justSkippedRef.current = skipped;
    setTypedIndex(nextIndex);
  }, [targetText, turnKey]);

  const readyToSend = Boolean(targetText && typedIndex >= targetText.length);

  const focusTouchInput = useCallback(() => {
    sfx.warmUp();
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(pointer: coarse)").matches
    ) {
      mobileInputRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const submitTypedReply = useCallback(() => {
    if (!activeChoice || !readyToSend || sentRef.current) return;
    sentRef.current = true;
    mobileInputRef.current?.blur();
    sfx.messageSend();
    onCompleteChoice(activeChoice, { wpm, accuracy });
  }, [accuracy, activeChoice, onCompleteChoice, readyToSend, wpm]);

  const handlePickFirstOption = useCallback(
    (choice: ScenarioChoice) => {
      if (choice.quality === "grounded") {
        sfx.tick(560);
        setPickHint(null);
        setPickedToType(choice);
        focusTouchInput();
      } else {
        sfx.keyMiss();
        setDismissedIds((prev) =>
          prev.includes(choice.id) ? prev : [...prev, choice.id]
        );
        setPickHint(
          choice.quality === "mixed"
            ? "Notice the hedging or people-pleasing urge - try the steadier reply."
            : "Notice the defensive snap - try the calmer, direct reply."
        );
      }
    },
    [focusTouchInput]
  );

  const processChar = useCallback(
    (rawChar: string) => {
      if (!targetText || readyToSend) return;

      const expected = targetText[typedIndex];
      if (!expected) return;

      const isLetterOrDigit = /^[a-zA-Z0-9]$/.test(rawChar);
      const isSpace = rawChar === " ";
      const isPunct = isAutoGlideChar(rawChar);

      if (
        (isPunct || isSpace) &&
        rawChar !== expected &&
        justSkippedRef.current.has(rawChar)
      ) {
        return;
      }

      if (!isLetterOrDigit && !isSpace && !isPunct) return;

      if (!startAtRef.current) startAtRef.current = Date.now();

      const matched =
        rawChar.toLowerCase() === expected.toLowerCase() ||
        (expected === "-" && isSpace);

      attemptCharsRef.current += 1;

      if (matched) {
        correctCharsRef.current += 1;
        // Fire keystroke SFX FIRST for zero perceived delay
        sfx.keyThock({
          spacebar: isSpace,
          streakIndex: correctCharsRef.current,
          intensity: 0.9,
          flowLevel: 2,
        });

        setMistypedChar(null);
        const { nextIndex, skipped } = advanceWithGlide(
          targetText,
          typedIndex + 1
        );
        justSkippedRef.current = skipped;
        setTypedIndex(nextIndex);

        const elapsedMin = Math.max(
          0.03,
          (Date.now() - startAtRef.current) / 60000
        );
        setWpm(
          Math.min(180, Math.round(correctCharsRef.current / 5 / elapsedMin))
        );
        setAccuracy(
          Math.round((correctCharsRef.current / attemptCharsRef.current) * 100)
        );

        if (nextIndex >= targetText.length) {
          sfx.tick(620);
        }
      } else {
        sfx.keyMiss();
        setMistypedChar({ index: typedIndex, wrongKey: rawChar });
        setMissNudgeKey((n) => n + 1);
        setAccuracy(
          Math.round((correctCharsRef.current / attemptCharsRef.current) * 100)
        );
      }
    },
    [readyToSend, targetText, typedIndex]
  );

  // Direct desktop keydown handler (zero extra frame lag)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Don't hijack typing if user is inside another input/textarea
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isOurMobileInput = document.activeElement === mobileInputRef.current;
      if (
        !isOurMobileInput &&
        (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT")
      ) {
        return;
      }

      const isCoarsePointer =
        typeof window !== "undefined" &&
        window.matchMedia?.("(pointer: coarse)").matches;
      if (isOurMobileInput && isCoarsePointer) {
        if (e.key === "Enter" && readyToSend) {
          e.preventDefault();
          submitTypedReply();
        } else if (e.key === " ") {
          e.preventDefault();
          processChar(" ");
        }
        return;
      }

      if (!activeChoice && subStyle === "pick_first") {
        if (["1", "2", "3"].includes(e.key)) {
          const opt = choices[Number(e.key) - 1];
          if (opt && !dismissedIds.includes(opt.id)) {
            e.preventDefault();
            handlePickFirstOption(opt);
          }
        }
        return;
      }

      if (e.key === "Enter") {
        if (readyToSend) {
          e.preventDefault();
          submitTypedReply();
        }
        return;
      }

      if (e.key.length === 1) {
        e.preventDefault();
        processChar(e.key);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        activeChoice &&
        e.key.length === 1 &&
        /^[a-zA-Z0-9 -]$/.test(e.key)
      ) {
        sfx.keyUp();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    activeChoice,
    choices,
    dismissedIds,
    handlePickFirstOption,
    processChar,
    readyToSend,
    subStyle,
    submitTypedReply,
  ]);

  const progressRatio =
    targetText.length > 0 ? Math.min(1, typedIndex / targetText.length) : 0;

  return (
    <div className="space-y-3">
      {/* Subtle Sub-mode Row: Guided vs. Pick first */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <Keyboard className="h-3.5 w-3.5 text-emerald-300/80" />
          {!activeChoice
            ? "Pick the steadiest reply first, then type it out"
            : readyToSend
              ? "Ready - press Enter or tap Send"
              : isTextFormat
                ? "Type the calm reply below"
                : "Type how you'd say it calmly"}
        </span>

        <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => {
              sfx.tick(520);
              setSubStyle("guided");
              setPickHint(null);
            }}
            className={`rounded-full px-2.5 py-0.5 transition cursor-pointer ${
              subStyle === "guided"
                ? "bg-white/[0.12] text-zinc-100 font-medium"
                : "text-zinc-500 hover:text-zinc-200"
            }`}
          >
            Guided
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.tick(540);
              setSubStyle("pick_first");
              setPickedToType(null);
              setDismissedIds([]);
              setPickHint(null);
            }}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 transition cursor-pointer ${
              subStyle === "pick_first"
                ? "bg-white/[0.12] text-zinc-100 font-medium"
                : "text-zinc-500 hover:text-zinc-200"
            }`}
          >
            <Pointer className="h-2.5 w-2.5" />
            Pick first
          </button>
        </div>
      </div>

      {/* Pick-First Choice List (when Pick First is selected and not yet picked) */}
      {subStyle === "pick_first" && !pickedToType ? (
        <div className="space-y-2">
          {pickHint && (
            <p className="text-xs text-rose-200/85 leading-relaxed">{pickHint}</p>
          )}
          {choices.map((choice, idx) => {
            const isDismissed = dismissedIds.includes(choice.id);
            return (
              <button
                key={choice.id}
                type="button"
                disabled={isDismissed}
                onClick={() => handlePickFirstOption(choice)}
                className={`w-full rounded-2xl border px-3.5 py-2.5 sm:px-4 sm:py-3 text-left text-[13px] sm:text-sm leading-relaxed transition ${
                  isDismissed
                    ? "border-transparent bg-white/[0.01] text-zinc-500 opacity-40 line-through cursor-default"
                    : "border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] hover:border-[var(--border-strong)] text-zinc-100 cursor-pointer"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span>{choice.label}</span>
                  <span className="hidden sm:inline font-mono text-[11px] text-zinc-600 shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        /* Ghost-Text Typing Composer (keyboard-focusable with screen-reader live feedback) */
        <div
          tabIndex={0}
          role="textbox"
          aria-multiline="false"
          aria-label={`Type the calm response: ${targetText}`}
          onClick={focusTouchInput}
          className="relative rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-4 sm:px-5 sm:py-5 cursor-text overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span className="sr-only" role="status" aria-live="polite">
            {readyToSend
              ? "Response complete. Press Enter or activate Send to submit."
              : mistypedChar
                ? `Typed ${mistypedChar.wrongKey}, expected ${targetText[mistypedChar.index] === " " ? "space" : targetText[mistypedChar.index]}.`
                : ""}
          </span>
          {/* Hidden mobile input for touch keyboards */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitTypedReply();
            }}
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <input
              ref={mobileInputRef}
              tabIndex={-1}
              type="text"
              inputMode="text"
              enterKeyHint="send"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-label="Type your calm response"
              value=""
              onFocus={() => setMobileFocused(true)}
              onBlur={() => setMobileFocused(false)}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) return;
                for (const ch of val) {
                  processChar(ch);
                }
              }}
              className="opacity-0 h-px w-px"
            />
          </form>

          {/* Hairline progress bar */}
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-white/[0.05]"
          >
            <div
              style={{
                transform: `scaleX(${progressRatio})`,
                transformOrigin: "left",
              }}
              className={`h-full w-full transition-transform duration-150 ease-out ${
                readyToSend ? "bg-emerald-300/80" : "bg-zinc-200/45"
              }`}
            />
          </div>

          <div className="flex items-end justify-between gap-3">
            <motion.div
              key={missNudgeKey}
              animate={
                !prefersReducedMotion && missNudgeKey > 0
                  ? { x: [0, -3, 3, -1.5, 0] }
                  : undefined
              }
              transition={{ duration: 0.2, ease: EASE_PEACE }}
              className="font-serif-soft text-[19px] sm:text-[23px] leading-[1.45] tracking-[0.005em] min-w-0 flex-1 select-none"
            >
              {targetText.split("").map((ch, idx) => {
                const isTyped = idx < typedIndex;
                const isCurrent = idx === typedIndex && !readyToSend;
                const isMistyped = mistypedChar?.index === idx;

                return (
                  <span
                    key={idx}
                    className={
                      isTyped
                        ? "text-zinc-50"
                        : isMistyped
                          ? "text-rose-300 underline decoration-rose-400/80 underline-offset-4"
                          : isCurrent
                            ? "text-zinc-100 border-b-2 border-emerald-300/85 pb-[1px]"
                            : "text-zinc-400/90"
                    }
                  >
                    {ch}
                  </span>
                );
              })}
            </motion.div>

            <button
              type="button"
              disabled={!readyToSend}
              onClick={(e) => {
                e.stopPropagation();
                submitTypedReply();
              }}
              aria-label="Send response"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                readyToSend
                  ? "bg-zinc-100 text-zinc-950 hover:bg-white cursor-pointer"
                  : "bg-white/[0.05] text-zinc-600 cursor-default"
              }`}
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
            <span>
              {readyToSend ? (
                <>
                  Press{" "}
                  <kbd className="rounded border border-[var(--border-subtle)] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                    Enter
                  </kbd>{" "}
                  to send
                </>
              ) : mobileFocused ? (
                "Typing..."
              ) : (
                <span className="sm:hidden">Tap here to open keyboard</span>
              )}
              {!readyToSend && (
                <span className="hidden sm:inline">
                  Start typing anywhere · punctuation glides automatically
                </span>
              )}
            </span>

            {wpm > 0 && (
              <span className="font-mono text-zinc-400">
                {wpm} wpm · {accuracy}%
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
