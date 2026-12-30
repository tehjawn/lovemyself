"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { RotatingCalmText } from "@/components/RotatingCalmText";
import {
  ArrowRight,
  ChevronDown,
  Feather,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type {
  CheckInRecord,
  PatternReviewRecord,
  SmallWinRecord,
} from "@/types/mirror";
import { EASE_PEACE, TRANSITION_PAGE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import { getOuraEnabled, subscribeOuraEnabled } from "@/lib/ouraPreference";
import {
  isWebMode,
  webGenerateReview,
  webListCheckIns,
  webListReviews,
  webListWins,
} from "@/lib/webStore";
import {
  buildStorySlides,
  computeEmotionalSnapshot,
  formatChapterDateRange,
  softenClinicalText,
  toneToVisualClass,
  type FeelingTone,
} from "@/lib/reviewStory";
import { WinSticker } from "@/components/WinStickers";

const ReviewStoryDeck = dynamic(
  () => import("@/components/ReviewStoryDeck").then((m) => m.ReviewStoryDeck),
  { ssr: false }
);

const MINI_WAVE_Y: Record<FeelingTone, number> = {
  still: -10,
  steady: -5,
  stirred: 0,
  heavy: 6,
  flooded: 10,
};

export default function PatternReviewPage() {
  const router = useRouter();
  const [period, setPeriod] = useState<"weekly" | "monthly">("weekly");
  const [reviews, setReviews] = useState<PatternReviewRecord[]>([]);
  const [checkIns, setCheckIns] = useState<CheckInRecord[]>([]);
  const [wins, setWins] = useState<SmallWinRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [showWrittenNotes, setShowWrittenNotes] = useState(false);
  const [ouraEnabled, setOuraEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setOuraEnabled(getOuraEnabled());
    const unsub = subscribeOuraEnabled(setOuraEnabled);

    const loadAll = async () => {
      try {
        if (isWebMode()) {
          const revList = webListReviews();
          const ciList = webListCheckIns(120);
          const winList = webListWins();
          if (cancelled) return;
          setReviews(revList);
          setCheckIns(ciList);
          setWins(winList);
          if (revList.length > 0) setActiveId(revList[0].id);
          return;
        }

        const [revRes, ciRes, winRes] = await Promise.all([
          fetch("/api/reviews", { cache: "no-store" }),
          fetch("/api/check-ins?limit=120", { cache: "no-store" }),
          fetch("/api/wins", { cache: "no-store" }),
        ]);

        const revData = revRes.ok ? await revRes.json() : { reviews: [] };
        const ciData = ciRes.ok ? await ciRes.json() : { checkIns: [] };
        const winData = winRes.ok ? await winRes.json() : { wins: [] };

        if (cancelled) return;
        const revList = revData.reviews || [];
        setReviews(revList);
        setCheckIns(ciData.checkIns || []);
        setWins(winData.wins || []);
        if (revList.length > 0) setActiveId(revList[0].id);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const windowDays = period === "monthly" ? 30 : 14;

  // Match the selected period's newest review if available (never bleed weekly into monthly)
  const activeReview = useMemo(() => {
    if (activeId) {
      const match = reviews.find((r) => r.id === activeId && r.periodType === period);
      if (match) return match;
    }
    const matchingPeriod = reviews.find((r) => r.periodType === period);
    return matchingPeriod || null;
  }, [reviews, activeId, period]);

  const snapshot = useMemo(
    () => computeEmotionalSnapshot(checkIns, wins, windowDays),
    [checkIns, wins, windowDays]
  );

  const storySlides = useMemo(
    () => buildStorySlides(activeReview, snapshot, ouraEnabled),
    [activeReview, snapshot, ouraEnabled]
  );

  const openTrends = () => {
    sfx.tick(520);
    if (
      typeof window !== "undefined" &&
      window.location.pathname.startsWith("/insights")
    ) {
      window.dispatchEvent(
        new CustomEvent("lovemyself:journey-tab", { detail: { tab: "trends" } })
      );
    } else {
      router.push("/insights?tab=trends");
    }
  };

  const handleRefreshChapter = async (openAfter = false) => {
    setGenerating(true);
    sfx.tick(580);
    try {
      if (isWebMode()) {
        const data = webGenerateReview(period);
        sfx.chime();
        setReviews(data.reviews);
        setActiveId(data.review.id);
        if (openAfter) {
          setStoryOpen(true);
        } else {
          showCalmToast({
            message:
              period === "monthly"
                ? "Refreshed your 30-day story"
                : "Refreshed your 2-week story",
            tone: "sage",
            durationMs: 2600,
          });
        }
        return;
      }

      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodType: period }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not refresh story right now");
      sfx.chime();
      setReviews(data.reviews);
      setActiveId(data.review.id);
      if (openAfter) {
        setStoryOpen(true);
      } else {
        showCalmToast({
          message:
            period === "monthly"
              ? "Refreshed your 30-day story"
              : "Refreshed your 2-week story",
          tone: "sage",
          durationMs: 2600,
        });
      }
    } catch (err) {
      showCalmToast({
        message:
          err instanceof Error ? err.message : "Could not refresh story right now",
        tone: "amber",
        durationMs: 3200,
      });
    } finally {
      setGenerating(false);
    }
  };

  const weatherVis = toneToVisualClass(snapshot.weather.tone);
  const coverSlide = storySlides[0];
  const heroHeadline =
    coverSlide?.kind === "cover"
      ? coverSlide.headline
      : snapshot.weather.poeticLine;
  const rangeLabel = formatChapterDateRange(
    activeReview?.startDate || snapshot.startDate,
    activeReview?.endDate || snapshot.endDate
  );

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="h-52 rounded-3xl mirror-shimmer" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-44 rounded-3xl mirror-shimmer" />
          <div className="h-44 rounded-3xl mirror-shimmer" />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-5xl mx-auto space-y-6 sm:space-y-8 pb-8"
    >
      {/* Top Quiet Header + Period Switcher */}
      <header className="flex items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="hidden sm:block text-[11px] uppercase tracking-[0.16em] text-zinc-500">
            Journey
          </div>
          <h1 className="font-serif-soft text-[1.7rem] sm:text-4xl text-zinc-50 leading-tight">
            Review
          </h1>
        </div>

        {/* Compact 2-week / 30-day pill switcher */}
        <div
          role="tablist"
          aria-label="Review timeframe"
          className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1 text-xs shrink-0"
        >
          {(
            [
              { id: "weekly", label: "2 weeks" },
              { id: "monthly", label: "30 days" },
            ] as const
          ).map((item) => {
            const selected = period === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  sfx.tick(500);
                  setPeriod(item.id);
                  const matching = reviews.find((r) => r.periodType === item.id);
                  setActiveId(matching ? matching.id : null);
                }}
                className={`rounded-full px-3 py-1 font-medium whitespace-nowrap transition cursor-pointer ${
                  selected
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* 1. HERO STORY INVITATION CARD (Centerpiece -> Launches Spotify-Wrapped-style Deck) */}
      <section className="relative overflow-hidden mirror-card rounded-3xl p-5 sm:p-8 space-y-5">
        <div
          aria-hidden
          style={{
            background: `radial-gradient(ellipse 65% 75% at 88% 12%, ${weatherVis.glow} 0%, transparent 72%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />

        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${weatherVis.pill}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${weatherVis.dot}`} />
              <span>{snapshot.weather.label}</span>
            </span>
            <span className="text-xs text-zinc-500">{rangeLabel}</span>
          </div>

          <h2 className="font-serif-soft text-[1.45rem] sm:text-[1.95rem] text-zinc-50 leading-[1.3] max-w-xl">
            {heroHeadline}
          </h2>

          <div className="flex items-center gap-2.5 pt-1">
            {snapshot.hasEntries || activeReview ? (
              <button
                type="button"
                onClick={() => {
                  sfx.chime();
                  setStoryOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
                <span>Open your story</span>
              </button>
            ) : (
              <Link
                href="/check-in"
                onClick={() => sfx.tick(560)}
                className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-medium transition"
              >
                <Sparkles className="h-4 w-4" />
                <span>Log your first check-in</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* 2. VISUAL-FORWARD FEELING QUICK CARDS (No tables, no grades, pure emotional texture) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Card A: Feelings Palette */}
        <div className="mirror-card rounded-3xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
              What you felt most
            </div>

            {snapshot.topFeelings.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {snapshot.topFeelings.map((f, i) => {
                  const vis = toneToVisualClass(f.tone);
                  return (
                    <span
                      key={f.word}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 transition ${vis.pill} ${
                        i === 0 ? "text-sm font-medium" : "text-xs opacity-90"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${vis.dot}`} />
                      {f.word}
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="font-serif-soft text-lg text-zinc-300 leading-snug">
                Your feelings palette will bloom as you name how days feel.
              </p>
            )}
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            {snapshot.topFeelings.length > 0
              ? heroHeadline === snapshot.weather.poeticLine
                ? "The feelings that showed up most often across these days."
                : snapshot.weather.poeticLine
              : "Tap a couple of feeling words during Quick Check-in."}
          </p>
        </div>

        {/* Card B: Organic Mood Wave + Body Echo */}
        <div className="mirror-card rounded-3xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                How your days moved
              </span>
              {snapshot.moodWave.length > 1 && (
                <span className="text-[11px] text-zinc-500">
                  {snapshot.moodWave[0]?.shortDate} -{" "}
                  {snapshot.moodWave[snapshot.moodWave.length - 1]?.shortDate}
                </span>
              )}
            </div>

            {snapshot.moodWave.length > 0 ? (
              <div className="relative h-12 w-full">
                {snapshot.moodWave.length > 1 && (
                  <svg
                    viewBox="0 0 240 48"
                    preserveAspectRatio="none"
                    aria-hidden
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    <path
                      d={(() => {
                        const pts = snapshot.moodWave.map((pt, idx) => {
                          const count = snapshot.moodWave.length;
                          const pad = count <= 4 ? 36 : 10;
                          const span = 240 - pad * 2;
                          const x =
                            count === 1
                              ? 120
                              : pad + (idx / (count - 1)) * span;
                          const y = 24 + (MINI_WAVE_Y[pt.tone] ?? 0);
                          return { x, y };
                        });
                        return pts.reduce((acc, p, i) => {
                          if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
                          const prev = pts[i - 1];
                          const cx = ((prev.x + p.x) / 2).toFixed(1);
                          return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
                        }, "");
                      })()}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.25"
                      className="text-white/[0.14]"
                    />
                  </svg>
                )}
                <div
                  className={`relative z-10 flex items-center h-full px-1 ${
                    snapshot.moodWave.length <= 4
                      ? "justify-evenly gap-3"
                      : "justify-between gap-1.5"
                  }`}
                >
                  {snapshot.moodWave.map((pt, idx) => {
                    const vis = toneToVisualClass(pt.tone);
                    return (
                      <div
                        key={`${pt.date}-${idx}`}
                        title={
                          pt.feeling
                            ? `${pt.shortDate}: ${pt.feeling}`
                            : pt.shortDate
                        }
                        style={{
                          transform: `translateY(${MINI_WAVE_Y[pt.tone]}px)`,
                          boxShadow: `0 0 10px ${vis.glow}`,
                        }}
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${vis.dot}`}
                      />
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 h-12">
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <span
                    key={n}
                    className="h-2 w-2 rounded-full bg-white/[0.1]"
                  />
                ))}
              </div>
            )}
          </div>

          <div className="text-xs text-zinc-400 leading-relaxed">
            {snapshot.bodyEcho ? (
              <>
                Body spoke most in{" "}
                <span className="text-zinc-200">{snapshot.bodyEcho.label}</span>{" "}
                ({snapshot.bodyEcho.cue.toLowerCase()}).
              </>
            ) : snapshot.hasEntries ? (
              "Your body felt mostly at ease across these moments."
            ) : (
              "Each check-in adds a soft stone to your emotional wave."
            )}
          </div>
        </div>

        {/* Card C: A Moment Worth Keeping (Featured Small Win or Calm Pause) */}
        {(snapshot.featuredWin || snapshot.calmMoment) && (
          <div className="sm:col-span-2 mirror-card rounded-3xl p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400/10 border border-amber-300/15">
                {snapshot.featuredWin ? (
                  <WinSticker
                    id={snapshot.featuredWin.sticker}
                    className="h-8 w-8"
                  />
                ) : (
                  <Feather className="h-5 w-5 text-amber-200" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                  {snapshot.featuredWin
                    ? "A moment worth keeping"
                    : "A steady pause"}
                </div>
                <div className="font-serif-soft text-base sm:text-lg text-zinc-100 leading-snug line-clamp-2">
                  {snapshot.featuredWin
                    ? snapshot.featuredWin.title
                    : snapshot.calmMoment}
                </div>
              </div>
            </div>

            <Link
              href={snapshot.featuredWin ? "/wins" : "/check-in"}
              onClick={() => sfx.tick(500)}
              aria-label="View moments"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-100 transition"
            >
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </section>

      {/* 3. QUIET EXPANDABLE WRITTEN NOTES (Optional reading view, tucked out of the way) */}
      {(activeReview || snapshot.hasEntries) && (
        <section className="border-t border-[var(--border-subtle)] pt-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            {activeReview ? (
              <button
                type="button"
                onClick={() => {
                  sfx.tick(500);
                  setShowWrittenNotes((v) => !v);
                }}
                className="flex flex-1 items-center justify-between py-2 text-left group cursor-pointer"
              >
                <span className="text-sm text-zinc-300 group-hover:text-zinc-50 transition">
                  Read written chapter notes
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400 group-hover:text-zinc-100 transition">
                  <span>{showWrittenNotes ? "Hide" : "Show"}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-300 ${
                      showWrittenNotes ? "rotate-180" : "rotate-0"
                    }`}
                  />
                </span>
              </button>
            ) : (
              <span className="text-sm text-zinc-400 py-2">
                Written chapter notes
              </span>
            )}

            <button
              type="button"
              disabled={generating}
              onClick={() => void handleRefreshChapter(false)}
              title="Update written chapter notes"
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04] whitespace-nowrap transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {generating ? (
                <RotatingCalmText
                  phrases={[
                    "Looking back over your entries...",
                    "Tracing the emotional weather...",
                    "Gathering the quiet shifts...",
                  ]}
                />
              ) : (
                <span>Update notes</span>
              )}
            </button>
          </div>

          <AnimatePresence>
            {activeReview && showWrittenNotes && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.34, ease: EASE_PEACE }}
                className="overflow-hidden"
              >
                <div className="space-y-6 pb-3 pt-1 max-w-2xl">
                  {reviews.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                      {reviews.slice(0, 6).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            sfx.tick(500);
                            setActiveId(r.id);
                          }}
                          className={`rounded-full border px-3 py-1 text-xs transition cursor-pointer ${
                            activeReview.id === r.id
                              ? "border-[var(--border-strong)] bg-white/[0.09] text-zinc-100"
                              : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {formatChapterDateRange(r.startDate, r.endDate)}
                        </button>
                      ))}
                    </div>
                  )}

                  {activeReview.progressMarkers.length > 0 && (
                    <div className="space-y-3">
                      <div className="text-[11px] uppercase tracking-[0.15em] text-emerald-300/80">
                        What&apos;s been steadying
                      </div>
                      {activeReview.progressMarkers.map((p, i) => (
                        <div key={i} className="space-y-1">
                          <div className="font-serif-soft text-base text-zinc-100">
                            {softenClinicalText(p.title)}
                          </div>
                          <p className="text-sm text-zinc-400 leading-relaxed">
                            {softenClinicalText(p.detail)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeReview.blindSpots.length > 0 && (
                    <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]/70">
                      <div className="text-[11px] uppercase tracking-[0.15em] text-rose-200/80">
                        Where things felt tender
                      </div>
                      {activeReview.blindSpots.map((b, i) => (
                        <div key={i} className="space-y-1.5">
                          <div className="font-serif-soft text-base text-zinc-100">
                            {softenClinicalText(b.title)}
                          </div>
                          <p className="text-sm text-zinc-400 leading-relaxed">
                            {softenClinicalText(b.detail)}
                          </p>
                          {b.evidenceQuote && (
                            <blockquote className="border-l-2 border-[var(--border-strong)] pl-3.5 font-serif-soft italic text-sm text-zinc-300/85">
                              &ldquo;{b.evidenceQuote}&rdquo;
                            </blockquote>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {activeReview.skillReps.length > 0 && (
                    <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]/70">
                      <div className="text-[11px] uppercase tracking-[0.15em] text-amber-200/80">
                        A thread to carry forward
                      </div>
                      {activeReview.skillReps.map((rep, i) => (
                        <div key={i} className="space-y-1">
                          <div className="font-serif-soft text-base text-zinc-100">
                            {softenClinicalText(rep.title)}
                          </div>
                          <p className="text-sm text-zinc-400 leading-relaxed">
                            {softenClinicalText(rep.protocol)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* Quiet Footer Link to Trends */}
      <footer className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]/70 text-xs text-zinc-500">
        <span>Private on this device</span>
        <button
          type="button"
          onClick={openTrends}
          className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-zinc-50 transition py-1 cursor-pointer"
        >
          <span>See your Trends</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </footer>

      {/* Fullscreen Spotify-Wrapped-Esque Calm Story Review Deck */}
      <ReviewStoryDeck
        open={storyOpen}
        slides={storySlides}
        storyLabel={period === "monthly" ? "30-Day Story" : "2-Week Story"}
        onClose={() => setStoryOpen(false)}
        onOpenTrends={openTrends}
      />
    </motion.div>
  );
}
