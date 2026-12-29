"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BookOpen, RefreshCw, X } from "lucide-react";
import { WinSticker } from "@/components/WinStickers";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import {
  dismissEchoForToday,
  type GentleEchoItem,
  type GentlePresenceSummary,
} from "@/lib/gentlePresence";

function SanctuaryCandleGlyph({ lit }: { lit: boolean }) {
  return (
    <span className="relative flex h-5 w-5 items-center justify-center shrink-0">
      {lit && (
        <span
          aria-hidden
          style={{
            background:
              "radial-gradient(circle, rgba(232,199,144,0.34) 0%, rgba(232,199,144,0.08) 55%, transparent 75%)",
          }}
          className="pointer-events-none absolute -inset-1 rounded-full"
        />
      )}
      <svg
        viewBox="0 0 20 20"
        fill="none"
        className="relative h-[17px] w-[17px]"
        aria-hidden
      >
        {/* Warm flame (lit today) or quiet resting wick (waiting gently) */}
        {lit ? (
          <>
            <path
              d="M10 2.4C10 2.4 12.6 5.1 12.6 7.1C12.6 8.6 11.4 9.7 10 9.7C8.6 9.7 7.4 8.6 7.4 7.1C7.4 5.1 10 2.4 10 2.4Z"
              fill="#e8c790"
              fillOpacity="0.92"
            />
            <path
              d="M10 4.9C10 4.9 11.2 6.3 11.2 7.3C11.2 8.05 10.65 8.6 10 8.6C9.35 8.6 8.8 8.05 8.8 7.3C8.8 6.3 10 4.9 10 4.9Z"
              fill="#fbf3e4"
              fillOpacity="0.95"
            />
          </>
        ) : (
          <path
            d="M10 6.8V9.6"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            className="text-zinc-500"
          />
        )}
        {/* Minimal tapered candle body */}
        <rect
          x="7.1"
          y="10.2"
          width="5.8"
          height="7.4"
          rx="1.6"
          stroke="currentColor"
          strokeWidth="1.3"
          fill="currentColor"
          fillOpacity={lit ? "0.14" : "0.06"}
          className={lit ? "text-amber-200/85" : "text-zinc-500"}
        />
      </svg>
    </span>
  );
}

export function WeeklyRhythmStrip({
  presence,
}: {
  presence: GentlePresenceSummary;
}) {
  if (presence.totalDaysPresent === 0) return null;

  const daysText =
    presence.totalDaysPresent === 1
      ? "1 day reflected"
      : `${presence.totalDaysPresent} days reflected`;
  const tooltip = presence.presentToday
    ? `${daysText} - candle lit today (never resets)`
    : `${daysText} - check in to light today's candle (never resets)`;
  const href = presence.presentToday ? "/insights" : "/check-in";

  return (
    <Link
      href={href}
      onClick={() => sfx.tick(510)}
      title={tooltip}
      aria-label={tooltip}
      className={`group inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 transition-colors shrink-0 ${
        presence.presentToday
          ? "border-amber-300/20 bg-amber-300/[0.06] hover:bg-amber-300/[0.11] hover:border-amber-300/35"
          : "border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05] hover:border-[var(--border-strong)]"
      }`}
    >
      <SanctuaryCandleGlyph lit={presence.presentToday} />
      <span
        className={`text-xs font-medium tabular-nums leading-none ${
          presence.presentToday
            ? "text-amber-100/95"
            : "text-zinc-400 group-hover:text-zinc-200"
        }`}
      >
        {presence.totalDaysPresent}
      </span>
    </Link>
  );
}

export function GentleEchoCard({
  pool,
  initiallyDismissed = false,
}: {
  pool: GentleEchoItem[];
  initiallyDismissed?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(initiallyDismissed);

  if (dismissed || pool.length === 0) return null;

  const active = pool[index % pool.length];
  if (!active) return null;

  const isWin = active.kind === "win";

  return (
    <AnimatePresence>
      <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.42, ease: EASE_PEACE }}
        aria-label="A quiet echo from earlier"
        className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.018] px-5 sm:px-7 py-5 sm:py-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.035] border border-[var(--border-subtle)]">
              {isWin && active.sticker ? (
                <WinSticker id={active.sticker} className="h-6 w-6" />
              ) : (
                <BookOpen className="h-4 w-4 text-emerald-300/80" />
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-[0.13em] text-zinc-500">
                <span>A quiet echo</span>
                <span aria-hidden>·</span>
                <span>{active.relativeLabel}</span>
                <span aria-hidden>·</span>
                <span>{isWin ? "Small Win" : "Epiphany"}</span>
              </div>

              <p className="font-serif-soft text-base sm:text-[1.12rem] leading-relaxed text-zinc-100">
                &ldquo;{active.text}&rdquo;
              </p>

              {active.subtext && (
                <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                  {active.subtext}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            {pool.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setIndex((i) => (i + 1) % pool.length);
                  sfx.tick(500);
                }}
                title="See another memory"
                aria-label="See another memory"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}

            <Link
              href={active.href}
              onClick={() => sfx.tick(520)}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] hover:border-[var(--border-strong)] px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-100 transition-colors"
            >
              <span>{isWin ? "Small Wins" : "Epiphanies"}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>

            <button
              type="button"
              onClick={() => {
                dismissEchoForToday();
                setDismissed(true);
                sfx.tick(450);
              }}
              title="Rest for today"
              aria-label="Dismiss echo for today"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-600 hover:text-zinc-300 hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </motion.section>
    </AnimatePresence>
  );
}
