"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Cpu,
  Dumbbell,
  HeartPulse,
  Loader2,
  Quote,
  Sparkles,
  Terminal,
  TrendingUp,
} from "lucide-react";
import type { PatternReviewRecord } from "@/types/mirror";
import { sfx } from "@/lib/sfx";
import { getOuraEnabled, subscribeOuraEnabled } from "@/lib/ouraPreference";
import { isWebMode, webGenerateReview, webListReviews } from "@/lib/webStore";

export default function PatternReviewPage() {
  const [reviews, setReviews] = useState<PatternReviewRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [generating, setGenerating] = useState<"weekly" | "monthly" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ouraEnabled, setOuraEnabled] = useState(false);
  const [mobileSection, setMobileSection] = useState<
    "blindSpots" | "growth" | "practices"
  >("blindSpots");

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
        return;
      }
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Synthesis failed");
      sfx.chime();
      setReviews(data.reviews);
      setActiveId(data.review.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate review");
    } finally {
      setGenerating(null);
    }
  };

  const active = useMemo(
    () => reviews.find((r) => r.id === activeId) || reviews[0] || null,
    [reviews, activeId]
  );

  return (
    <div className="space-y-4 sm:space-y-7">
      {/* Header & Trigger Buttons */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4">
        <div className="hidden sm:block">
          <h1 className="font-sans text-2xl font-semibold tracking-tight text-zinc-50">
            Pattern Review
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            A gentle local summary of your recent patterns, signs of growth, and small practices to
            try next.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            disabled={Boolean(generating)}
            onClick={() => runReview("weekly")}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-full bg-zinc-100 text-zinc-950 px-3.5 sm:px-5 py-2.5 text-xs font-medium hover:bg-white transition cursor-pointer disabled:opacity-60"
          >
            {generating === "weekly" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span className="sm:hidden">Last 2 Weeks</span>
            <span className="hidden sm:inline">Reflect on Last 2 Weeks</span>
          </button>
          <button
            type="button"
            disabled={Boolean(generating)}
            onClick={() => runReview("monthly")}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.04] px-3.5 sm:px-5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] transition cursor-pointer disabled:opacity-60"
          >
            {generating === "monthly" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Calendar className="h-3.5 w-3.5" />
            )}
            <span className="sm:hidden">Last 30 Days</span>
            <span className="hidden sm:inline">Reflect on Last 30 Days</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Review Selector Strip (single horizontal scrollable row on mobile) */}
      {reviews.length > 0 && (
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 px-1 sm:mx-0 sm:px-0 sm:flex-wrap gap-2 py-1">
          {reviews.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setActiveId(r.id);
                sfx.tick(500);
              }}
              className={`shrink-0 rounded-xl border px-3.5 py-2 text-left transition cursor-pointer ${
                active?.id === r.id
                  ? "border-emerald-400/40 bg-emerald-500/10 text-zinc-100"
                  : "border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/15"
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider">
                {r.periodType} · {r.checkInCount} logs
              </div>
              <div className="font-mono text-[10px] text-zinc-500 mt-0.5">
                {r.startDate} → {r.endDate}
              </div>
            </button>
          ))}
        </div>
      )}

      {active && (
        <motion.div
          key={active.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
        >
          {/* Headline Card */}
          <div className="mirror-card rounded-3xl p-4 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 border border-violet-400/25 px-3 py-0.5 text-[11px] font-medium text-violet-200 uppercase">
                {active.periodType} Synthesis · {active.startDate} to {active.endDate}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-mono text-zinc-400">
                <Cpu className="h-3 w-3" /> {active.engine}
              </span>
            </div>
            <h2 className="text-lg md:text-xl font-semibold text-zinc-50 leading-snug">
              {active.headline}
            </h2>
            {ouraEnabled && active.biometricInsight && (
              <div className="flex items-start gap-2.5 rounded-2xl bg-indigo-500/[0.08] border border-indigo-400/20 p-3.5 text-xs text-indigo-100">
                <HeartPulse className="h-4 w-4 text-indigo-300 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-indigo-200">Sleep &amp; Rest: </span>
                  {active.biometricInsight}
                </div>
              </div>
            )}
          </div>

          {/* Mobile 3-Tab Switcher for Synthesis Pillars (keeps phones uncluttered; desktop stays 3-col) */}
          <div
            role="tablist"
            aria-label="Review pillars"
            className="lg:hidden grid grid-cols-3 gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1"
          >
            {(
              [
                { id: "blindSpots", label: `Blind Spots (${active.blindSpots.length})` },
                { id: "growth", label: `Growth (${active.progressMarkers.length})` },
                { id: "practices", label: `Practices (${active.skillReps.length})` },
              ] as const
            ).map((tab) => {
              const isSelected = mobileSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setMobileSection(tab.id);
                    sfx.tick(500);
                  }}
                  className={`rounded-full py-1.5 px-2 text-[11px] font-medium transition cursor-pointer truncate ${
                    isSelected
                      ? "bg-zinc-100 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* 3-Column Structured Synthesis */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 cv-auto">
            {/* Blind Spots */}
            <div
              className={`${
                mobileSection === "blindSpots" ? "block" : "hidden lg:block"
              } mirror-card rounded-2xl p-4 sm:p-5 space-y-3 sm:space-y-3.5`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-300">
                <AlertTriangle className="h-4 w-4" />
                Blind Spots
              </div>
              <div className="space-y-3">
                {active.blindSpots.map((b, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-rose-500/15 bg-rose-500/[0.04] p-3.5 space-y-2"
                  >
                    <div className="text-xs font-semibold text-zinc-100">{b.title}</div>
                    <p className="text-xs leading-relaxed text-zinc-300">{b.detail}</p>
                    {b.evidenceQuote && (
                      <div className="flex items-start gap-1.5 text-[11px] text-rose-200/80 italic pt-1 border-t border-white/[0.05]">
                        <Quote className="h-3 w-3 shrink-0 mt-0.5" />
                        <span>&ldquo;{b.evidenceQuote}&rdquo;</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Progress Markers */}
            <div
              className={`${
                mobileSection === "growth" ? "block" : "hidden lg:block"
              } mirror-card rounded-2xl p-4 sm:p-5 space-y-3 sm:space-y-3.5`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <TrendingUp className="h-4 w-4" />
                Signs of Growth
              </div>
              <div className="space-y-3">
                {active.progressMarkers.map((p, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-emerald-500/15 bg-emerald-500/[0.04] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100">
                        {p.title}
                      </span>
                      {p.markerId && (
                        <span className="font-mono text-[10px] rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                          #{p.markerId}
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300">{p.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Concrete Skill-Building Reps */}
            <div
              className={`${
                mobileSection === "practices" ? "block" : "hidden lg:block"
              } mirror-card rounded-2xl p-4 sm:p-5 space-y-3 sm:space-y-3.5`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Dumbbell className="h-4 w-4" />
                Small Practices to Try
              </div>
              <div className="space-y-3">
                {active.skillReps.map((rep, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100">
                        {rep.title}
                      </span>
                      {rep.targetMarkerId && (
                        <span className="font-mono text-[10px] rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                          #{rep.targetMarkerId}
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300">{rep.protocol}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Local Cron Automation Hint (Mac) or Open-Source Local AI Invite (Web) */}
      {isWebMode() ? (
        <div className="mirror-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Cpu className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <div className="font-medium text-zinc-200">
                Want deeper private AI pattern reviews?
              </div>
              <div className="text-zinc-500">
                Host LoveMyself locally on your Mac to unlock offline Ollama synthesis, neural Voice
                Guide, and whisper.cpp transcription.
              </div>
            </div>
          </div>
          <a
            href="https://github.com/tehjawn/lovemyself#run-fully-offline-on-apple-silicon-mac-full-local-ai-stack"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.06] transition shrink-0"
          >
            Open on GitHub <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      ) : (
        <div className="hidden lg:flex mirror-card rounded-2xl p-4 items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Terminal className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-medium text-zinc-200">
                Schedule Automatic Local Weekly Reviews (macOS cron / launchd)
              </div>
              <div className="text-zinc-500">
                Add this line to <code className="text-zinc-300">crontab -e</code> to trigger
                Sunday 8:00 PM offline synthesis automatically:
              </div>
            </div>
          </div>
          <code className="rounded-xl bg-black/50 border border-white/[0.08] px-3 py-2 text-[11px] font-mono text-emerald-300 overflow-x-auto">
            0 20 * * 0 cd ~/lovemyself &amp;&amp; pnpm review:weekly
          </code>
        </div>
      )}
    </div>
  );
}
