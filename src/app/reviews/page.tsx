"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  HeartPulse,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { PatternReviewRecord } from "@/types/mirror";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import { getOuraEnabled, subscribeOuraEnabled } from "@/lib/ouraPreference";
import { isWebMode, webGenerateReview, webListReviews } from "@/lib/webStore";

function formatEditorialDate(raw: string): string {
  if (!raw) return "";
  const iso = raw.length === 10 ? `${raw}T12:00:00` : raw;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatChapterRange(start: string, end: string): string {
  const s = formatEditorialDate(start);
  const e = formatEditorialDate(end);
  if (s && e && s !== e) return `${s} - ${e}`;
  return e || s || "Recent chapter";
}

function formatPeriodLabel(periodType: PatternReviewRecord["periodType"]): string {
  return periodType === "monthly" ? "30-day chapter" : "2-week chapter";
}

export default function PatternReviewPage() {
  const router = useRouter();
  const [reviews, setReviews] = useState<PatternReviewRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [generating, setGenerating] = useState<"weekly" | "monthly" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ouraEnabled, setOuraEnabled] = useState(false);

  const load = async () => {
    if (isWebMode()) {
      const list = webListReviews();
      setReviews(list);
      if (list.length > 0 && !activeId) setActiveId(list[0].id);
      return;
    }
    const res = await fetch("/api/reviews");
    if (res.ok) {
      const data = await res.json();
      const list = data.reviews || [];
      setReviews(list);
      if (list.length > 0 && !activeId) {
        setActiveId(list[0].id);
      }
    }
  };

  useEffect(() => {
    setOuraEnabled(getOuraEnabled());
    const unsub = subscribeOuraEnabled(setOuraEnabled);
    load();
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runReview = async (periodType: "weekly" | "monthly") => {
    setGenerating(periodType);
    setError(null);
    sfx.tick(580);
    try {
      if (isWebMode()) {
        const data = webGenerateReview(periodType);
        sfx.chime();
        setReviews(data.reviews);
        setActiveId(data.review.id);
        showCalmToast({
          message:
            periodType === "monthly"
              ? "Your 30-day chapter is ready"
              : "Your 2-week chapter is ready",
          tone: "sage",
          durationMs: 2600,
        });
        return;
      }
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not write chapter right now");
      sfx.chime();
      setReviews(data.reviews);
      setActiveId(data.review.id);
      showCalmToast({
        message:
          periodType === "monthly"
            ? "Your 30-day chapter is ready"
            : "Your 2-week chapter is ready",
        tone: "sage",
        durationMs: 2600,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not write chapter right now";
      setError(msg);
      showCalmToast({ message: msg, tone: "amber", durationMs: 3200 });
    } finally {
      setGenerating(null);
    }
  };

  const active = useMemo(
    () => reviews.find((r) => r.id === activeId) || reviews[0] || null,
    [reviews, activeId]
  );

  return (
    <div className="max-w-2xl mx-auto space-y-7 sm:space-y-9 pb-10">
      {/* Quiet Editorial Header & Chapter Trigger */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 sm:pb-6">
        <div className="space-y-1.5">
          <div className="hidden sm:block text-[11px] uppercase tracking-[0.16em] text-zinc-500">
            Journey
          </div>
          <h1 className="font-serif-soft text-[1.7rem] sm:text-4xl text-zinc-50 leading-tight">
            Review
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-md">
            Your recent check-ins woven into a quiet chapter you can actually read.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={Boolean(generating)}
            onClick={() => runReview("weekly")}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-3.5 sm:px-4 py-2 text-xs font-medium whitespace-nowrap hover:bg-white transition cursor-pointer disabled:opacity-60"
          >
            {generating === "weekly" ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="sm:hidden">2 weeks</span>
            <span className="hidden sm:inline">2-week chapter</span>
          </button>
          <button
            type="button"
            disabled={Boolean(generating)}
            onClick={() => runReview("monthly")}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] px-3.5 sm:px-4 py-2 text-xs font-medium whitespace-nowrap text-zinc-200 hover:bg-white/[0.07] transition cursor-pointer disabled:opacity-60"
          >
            {generating === "monthly" ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Calendar className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>30 days</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.07] px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Past Chapters Strip (only shown when multiple chapters exist) */}
      {reviews.length > 1 && (
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 px-1 sm:mx-0 sm:px-0 sm:flex-wrap gap-2">
          {reviews.map((r) => {
            const isSelected = active?.id === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setActiveId(r.id);
                  sfx.tick(500);
                }}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition cursor-pointer ${
                  isSelected
                    ? "border-[var(--border-strong)] bg-white/[0.09] text-zinc-100"
                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {formatChapterRange(r.startDate, r.endDate)}
              </button>
            );
          })}
        </div>
      )}

      {/* Warm Empty State */}
      {!active ? (
        <div className="mirror-card rounded-3xl px-6 py-10 sm:px-8 sm:py-12 text-center space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.03] text-zinc-300">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="space-y-2 max-w-sm mx-auto">
            <h2 className="font-serif-soft text-2xl text-zinc-100 leading-snug">
              Ready to read your recent chapter?
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              We&apos;ll gather your recent check-ins privately on this device and
              reflect back what shifted, what felt tender, and one small thread to
              carry forward.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              disabled={Boolean(generating)}
              onClick={() => runReview("weekly")}
              className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-medium transition cursor-pointer disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Write my first chapter
            </button>
          </div>
        </div>
      ) : (
        /* Editorial Story Chapter */
        <motion.article
          key={active.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: EASE_PEACE }}
          className="space-y-9 sm:space-y-11"
        >
          {/* Chapter Opening */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
              <span>{formatPeriodLabel(active.periodType)}</span>
              <span aria-hidden>·</span>
              <span>{formatChapterRange(active.startDate, active.endDate)}</span>
              {active.checkInCount > 0 && (
                <>
                  <span aria-hidden>·</span>
                  <span>
                    {active.checkInCount}{" "}
                    {active.checkInCount === 1 ? "check-in" : "check-ins"}
                  </span>
                </>
              )}
            </div>

            <h2 className="font-serif-soft text-[1.55rem] sm:text-[2rem] text-zinc-50 leading-[1.3] tracking-tight">
              {active.headline}
            </h2>

            {ouraEnabled && active.biometricInsight && (
              <p className="flex items-start gap-2.5 pt-1 text-sm text-zinc-400 italic leading-relaxed">
                <HeartPulse className="h-4 w-4 text-zinc-500 shrink-0 mt-1" />
                <span>{active.biometricInsight}</span>
              </p>
            )}
          </section>

          <div className="h-px w-12 bg-[var(--border-strong)]" aria-hidden />

          {/* Part I: What's Been Steadying */}
          {active.progressMarkers.length > 0 && (
            <section className="space-y-5">
              <div className="text-[11px] uppercase tracking-[0.16em] text-emerald-300/85">
                I · What&apos;s been steadying
              </div>
              <div className="space-y-6">
                {active.progressMarkers.map((p, i) => (
                  <div key={i} className="space-y-1.5">
                    <h3 className="font-serif-soft text-lg sm:text-[1.2rem] text-zinc-100 leading-snug">
                      {p.title}
                    </h3>
                    <p className="text-[0.94rem] text-zinc-300/95 leading-[1.75]">
                      {p.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Part II: Where Things Felt Tender */}
          {active.blindSpots.length > 0 && (
            <section className="space-y-5 pt-2 border-t border-[var(--border-subtle)]/70">
              <div className="pt-5 text-[11px] uppercase tracking-[0.16em] text-rose-200/80">
                II · Where things felt tender
              </div>
              <div className="space-y-7">
                {active.blindSpots.map((b, i) => (
                  <div key={i} className="space-y-2.5">
                    <h3 className="font-serif-soft text-lg sm:text-[1.2rem] text-zinc-100 leading-snug">
                      {b.title}
                    </h3>
                    <p className="text-[0.94rem] text-zinc-300/95 leading-[1.75]">
                      {b.detail}
                    </p>
                    {b.evidenceQuote && (
                      <blockquote className="mt-2 border-l-2 border-[var(--border-strong)] pl-4 py-0.5 font-serif-soft italic text-[0.96rem] text-zinc-300/85 leading-relaxed">
                        &ldquo;{b.evidenceQuote}&rdquo;
                      </blockquote>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Part III: A Thread to Carry Forward */}
          {active.skillReps.length > 0 && (
            <section className="space-y-5 pt-2 border-t border-[var(--border-subtle)]/70">
              <div className="pt-5 text-[11px] uppercase tracking-[0.16em] text-amber-200/80">
                III · A thread to carry forward
              </div>
              <div className="space-y-6">
                {active.skillReps.map((rep, i) => (
                  <div key={i} className="space-y-1.5">
                    <h3 className="font-serif-soft text-lg sm:text-[1.2rem] text-zinc-100 leading-snug">
                      {rep.title}
                    </h3>
                    <p className="text-[0.94rem] text-zinc-300/95 leading-[1.75]">
                      {rep.protocol}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Quiet Closing Footer Linking to Trends */}
          <footer className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-[var(--border-subtle)] text-xs text-zinc-500">
            <span>Kept privately on your device</span>
            <button
              type="button"
              onClick={() => {
                sfx.tick(520);
                if (
                  typeof window !== "undefined" &&
                  window.location.pathname.startsWith("/insights")
                ) {
                  window.dispatchEvent(
                    new CustomEvent("lovemyself:journey-tab", {
                      detail: { tab: "trends" },
                    })
                  );
                } else {
                  router.push("/insights?tab=trends");
                }
              }}
              className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-zinc-50 transition py-1 cursor-pointer"
            >
              <span>See your Trends</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </footer>
        </motion.article>
      )}
    </div>
  );
}
