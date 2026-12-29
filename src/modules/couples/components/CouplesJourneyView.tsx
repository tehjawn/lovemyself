"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  formatPartnerLabels,
  getPersonalNames,
  subscribeActiveCouplesSpaceId,
  subscribePersonalNames,
  type PersonalNames,
} from "@/lib/appSpace";
import { loadCouplesData } from "@/lib/couplesStore";
import type { CouplesDataBundle } from "@/modules/couples/types";

const CouplesAssessmentChart = dynamic(
  () =>
    import("@/modules/couples/components/CouplesJourneyCharts").then(
      (m) => m.CouplesAssessmentChart
    ),
  {
    ssr: false,
    loading: () => <div className="h-full w-full rounded-2xl mirror-shimmer" />,
  }
);
const CouplesPulseChart = dynamic(
  () =>
    import("@/modules/couples/components/CouplesJourneyCharts").then(
      (m) => m.CouplesPulseChart
    ),
  {
    ssr: false,
    loading: () => <div className="h-full w-full rounded-2xl mirror-shimmer" />,
  }
);

export function CouplesJourneyView() {
  const [bundle, setBundle] = useState<CouplesDataBundle | null>(null);
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });

  useEffect(() => {
    setNames(getPersonalNames());
    const unsub = subscribePersonalNames(setNames);
    loadCouplesData().then(setBundle);
    const unsubSpace = subscribeActiveCouplesSpaceId(() => {
      loadCouplesData().then(setBundle);
    });
    return () => {
      unsub();
      unsubSpace();
    };
  }, []);

  if (!bundle) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="h-9 w-64 rounded-2xl mirror-shimmer" />
        <div className="h-72 rounded-3xl mirror-shimmer" />
      </div>
    );
  }

  const labels = formatPartnerLabels(names);

  const assessmentSeries = [...bundle.assessments].reverse().map((a, idx) => ({
    label: `#${idx + 1} · ${a.createdAt.slice(5, 10)}`,
    overall: a.overallScore,
    safety: a.pillarScores.safety ?? 0,
    communication: a.pillarScores.communication ?? 0,
    repair: a.pillarScores.repair ?? 0,
  }));

  const pulseSeries = [...bundle.pulses]
    .reverse()
    .slice(-14)
    .map((p) => ({
      label: p.entryDate.slice(5),
      connection: p.connectionScore,
    }));

  const totalRepaired = bundle.loops.reduce((s, l) => s + l.repairedCount, 0);
  const journeyMilestones = [
    bundle.assessments.length > 0
      ? `${bundle.assessments.length} deep ${bundle.assessments.length === 1 ? "reflection" : "reflections"}`
      : null,
    bundle.pulses.length > 0
      ? `${bundle.pulses.length} shared ${bundle.pulses.length === 1 ? "pulse" : "pulses"}`
      : null,
    bundle.appreciations.length > 0
      ? `${bundle.appreciations.length} ${bundle.appreciations.length === 1 ? "appreciation" : "appreciations"}`
      : null,
    totalRepaired > 0
      ? `${totalRepaired} ${totalRepaired === 1 ? "loop" : "loops"} repaired`
      : null,
  ].filter(Boolean) as string[];

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
          Our Journey · {labels.pairTitle}
        </h1>
        <p className="text-sm text-zinc-400">
          How your shared connection, repair habits, and pillars grow over time.
        </p>
        {journeyMilestones.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-xs text-zinc-400">
            {journeyMilestones.map((item, idx) => (
              <React.Fragment key={item}>
                {idx > 0 && <span aria-hidden className="text-zinc-600">·</span>}
                <span>{item}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </header>

      {/* Couples Self-Check Trajectory */}
      <div className="mirror-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-soft text-lg text-zinc-100">Couples Deep Reflection Over Time</h2>
            <p className="text-xs text-zinc-400">Overall harmony alongside safety, communication &amp; repair</p>
          </div>
          <Link
            href="/us/check-in"
            className="rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.06] transition"
          >
            Deep Reflection
          </Link>
        </div>
        <div className="h-64">
          {assessmentSeries.length > 0 ? (
            <CouplesAssessmentChart data={assessmentSeries} />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-zinc-400">
              Complete your first Couples Deep Reflection to start your shared timeline.
            </div>
          )}
        </div>
      </div>

      {/* Connection Pulses */}
      <div className="mirror-card rounded-3xl p-6 space-y-4">
        <div>
          <h2 className="font-serif-soft text-lg text-zinc-100">Connection Pulse</h2>
          <p className="text-xs text-zinc-400">Recent daily warmth &amp; closeness check-ins</p>
        </div>
        <div className="h-56">
          {pulseSeries.length > 0 ? (
            <CouplesPulseChart data={pulseSeries} />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-zinc-400">
              Log Together Pulses to see your connection rhythm here.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
