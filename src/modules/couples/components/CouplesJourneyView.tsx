"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatPartnerLabels,
  getPersonalNames,
  subscribePersonalNames,
  type PersonalNames,
} from "@/lib/appSpace";
import { loadCouplesData } from "@/lib/couplesStore";
import type { CouplesDataBundle } from "@/modules/couples/types";

const TOOLTIP_STYLE = {
  backgroundColor: "var(--tooltip-bg)",
  border: "1px solid var(--tooltip-border)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "var(--tooltip-text)",
};

export function CouplesJourneyView() {
  const [bundle, setBundle] = useState<CouplesDataBundle | null>(null);
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });

  useEffect(() => {
    setNames(getPersonalNames());
    const unsub = subscribePersonalNames(setNames);
    loadCouplesData().then(setBundle);
    return unsub;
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
      connection: p.connectionScore * 20,
    }));

  const totalRepaired = bundle.loops.reduce((s, l) => s + l.repairedCount, 0);

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
          Our Journey · {labels.pairTitle}
        </h1>
        <p className="text-sm text-zinc-400">
          How your shared connection, repair habits, and pillars grow over time.
        </p>
      </header>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="mirror-card rounded-2xl p-4 space-y-1">
          <div className="text-xs text-zinc-400">Check-ins</div>
          <div className="font-serif-soft text-2xl text-zinc-50">{bundle.assessments.length}</div>
        </div>
        <div className="mirror-card rounded-2xl p-4 space-y-1">
          <div className="text-xs text-zinc-400">Shared Pulses</div>
          <div className="font-serif-soft text-2xl text-zinc-50">{bundle.pulses.length}</div>
        </div>
        <div className="mirror-card rounded-2xl p-4 space-y-1">
          <div className="text-xs text-zinc-400">Appreciations</div>
          <div className="font-serif-soft text-2xl text-amber-200">
            {bundle.appreciations.length}
          </div>
        </div>
        <div className="mirror-card rounded-2xl p-4 space-y-1">
          <div className="text-xs text-zinc-400">Loops Repaired</div>
          <div className="font-serif-soft text-2xl text-emerald-300">{totalRepaired}</div>
        </div>
      </div>

      {/* Couples Self-Check Trajectory */}
      <div className="mirror-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-soft text-lg text-zinc-100">Couples Self-Check Over Time</h2>
            <p className="text-xs text-zinc-400">Overall harmony alongside safety, communication &amp; repair</p>
          </div>
          <Link
            href="/us/check-in"
            className="rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.06] transition"
          >
            Self-Check
          </Link>
        </div>
        <div className="h-64">
          {assessmentSeries.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={assessmentSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
                <YAxis domain={[0, 100]} stroke="var(--text-secondary)" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line type="monotone" dataKey="overall" name="Overall %" stroke="#e5ddd2" strokeWidth={2.4} />
                <Line type="monotone" dataKey="safety" name="Safety" stroke="#99a78d" strokeWidth={1.6} dot={false} />
                <Line type="monotone" dataKey="communication" name="Communication" stroke="#d4bda0" strokeWidth={1.6} dot={false} />
                <Line type="monotone" dataKey="repair" name="Repair" stroke="#a3b2ba" strokeWidth={1.6} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-zinc-400">
              Complete your first Couples Self-Check to start your shared timeline.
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
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={pulseSeries}>
                <defs>
                  <linearGradient id="usConnGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#99a78d" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#99a78d" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
                <YAxis domain={[0, 100]} stroke="var(--text-secondary)" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="connection"
                  name="Connection %"
                  stroke="#99a78d"
                  strokeWidth={2}
                  fill="url(#usConnGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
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
