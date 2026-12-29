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

export function WeeklyRhythmStrip({
  presence,
}: {
  presence: GentlePresenceSummary;
}) {
  if (presence.totalDaysPresent === 0) return null;

  const daysLabel =
    presence.totalDaysPresent === 1
      ? "1 day with yourself"
      : `${presence.totalDaysPresent} days with yourself`;

  const href = presence.presentToday ? "/insights" : "/check-in";

  return (
    <Link
      href={href}
      onClick={() => sfx.tick(510)}
      title="Every day you check in, reflect, or keep a small win counts - and never resets."
      className="group inline-flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-3.5 sm:rounded-full sm:border sm:border-[var(--border-subtle)] sm:bg-white/[0.018] sm:hover:bg-white/[0.04] sm:hover:border-[var(--border-strong)] py-0.5 sm:px-3.5 sm:py-2 transition-colors"
    >
      {/* 7 quiet organic day dots */}
      <div
        className="flex items-center gap-2"
        aria-label={`${presence.daysThisWeek} of the last 7 days present`}
      >
        {presence.last7Days.map((day) => (
          <div
            key={day.dateKey}
            title={`${day.weekdayFull} · ${
              day.present
                ? "Tended to yourself"
                : day.isToday
                  ? "Here whenever you're ready"
                  : "Resting day"
            }`}
            className="flex flex-col items-center gap-1"
          >
            <span
              className={`block h-2 w-2 rounded-full transition-all duration-300 ${
                day.present && day.isToday
                  ? "bg-emerald-300 ring-2 ring-emerald-400/30"
                  : day.present
                    ? "bg-emerald-300/75"
                    : day.isToday
                      ? "border border-zinc-400/65 bg-transparent"
                      : "bg-white/[0.11]"
              }`}
            />
            <span
              className={`text-[9px] leading-none tracking-wide ${
                day.isToday ? "text-zinc-300 font-medium" : "text-zinc-600"
              }`}
            >
              {day.weekdayShort}
            </span>
          </div>
        ))}
      </div>

      <span aria-hidden className="h-3.5 w-px bg-[var(--border-subtle)] shrink-0" />

      <span className="text-xs text-zinc-400 group-hover:text-zinc-200 transition-colors tabular-nums whitespace-nowrap">
        {daysLabel}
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
