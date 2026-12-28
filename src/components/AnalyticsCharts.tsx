"use client";

import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const TOOLTIP_STYLE = {
  backgroundColor: "var(--tooltip-bg)",
  border: "1px solid var(--tooltip-border)",
  borderRadius: "14px",
  fontSize: "12px",
  color: "var(--tooltip-text)",
};

export interface AssessmentTimelinePoint {
  id: string;
  date: string;
  label: string;
  overallScore: number;
  archetypeName: string;
  ownership: number;
  autonomy: number;
  deescalation: number;
  non_reactive: number;
  direct_expression: number;
  repair: number;
}

export interface AnalyticsTimelinePoint {
  date: string;
  label: string;
  anxiety: number;
  mood: number;
  restraint: number;
  defensiveness: number;
  hedging: number;
  overExplaining: number;
  blameShifting: number;
  maturitySignal: number;
  reactivity: number;
  sleepScore: number | null;
  hrvMs: number | null;
}

export interface SleepCorrelationPoint {
  date: string;
  sleepScore: number;
  hrvMs: number;
  anxiety: number;
  reactivity: number;
  restraint: number;
}

export interface TensionBarPoint {
  region: string;
  name: string;
  count: number;
  totalIntensity: number;
  avgAnxiety: number;
}

const MAX_CHART_POINTS = 96;

/**
 * Downsamples very long multi-year series cleanly (preserving first, last, and
 * evenly spaced trend points) so Recharts stays 60fps even after 1,000+ entries.
 */
function downsampleSeries<T>(data: T[], maxPoints = MAX_CHART_POINTS): T[] {
  if (data.length <= maxPoints) return data;
  const out: T[] = [data[0]];
  const step = (data.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i++) {
    out.push(data[Math.round(i * step)]);
  }
  out.push(data[data.length - 1]);
  return out;
}

export const AssessmentTrajectoryChart = React.memo(function AssessmentTrajectoryChart({
  data,
}: {
  data: AssessmentTimelinePoint[];
}) {
  const series = useMemo(() => downsampleSeries(data, 60), [data]);
  const animate = series.length <= 50;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={series}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
        <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12.5} />
        <YAxis domain={[0, 100]} stroke="var(--text-secondary)" fontSize={12.5} />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Legend wrapperStyle={{ fontSize: "12.5px", paddingTop: "8px" }} />
        <Line
          type="monotone"
          dataKey="overallScore"
          name="Overall %"
          stroke="var(--theme-accent)"
          strokeWidth={2.4}
          dot={{ r: 3.5 }}
          isAnimationActive={animate}
        />
        <Line
          type="monotone"
          dataKey="ownership"
          name="Ownership"
          stroke="#cfc4b5"
          strokeWidth={1.3}
          dot={false}
          isAnimationActive={animate}
        />
        <Line
          type="monotone"
          dataKey="non_reactive"
          name="Non-Reactive"
          stroke="#d9c2a5"
          strokeWidth={1.3}
          dot={false}
          isAnimationActive={animate}
        />
        <Line
          type="monotone"
          dataKey="direct_expression"
          name="Directness"
          stroke="#a99bb2"
          strokeWidth={1.3}
          dot={false}
          isAnimationActive={animate}
        />
        <Line
          type="monotone"
          dataKey="repair"
          name="Repair"
          stroke="#b4c0c6"
          strokeWidth={1.3}
          dot={false}
          isAnimationActive={animate}
        />
      </LineChart>
    </ResponsiveContainer>
  );
});

export const CalmVsTensionChart = React.memo(function CalmVsTensionChart({
  data,
}: {
  data: AnalyticsTimelinePoint[];
}) {
  const series = useMemo(() => downsampleSeries(data), [data]);
  const animate = series.length <= 60;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={series}>
        <defs>
          <linearGradient id="matFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--theme-accent)" stopOpacity={0.35} />
            <stop offset="95%" stopColor="var(--theme-accent)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="reactFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-rose-400)" stopOpacity={0.28} />
            <stop offset="95%" stopColor="var(--color-rose-400)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
        <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12.5} />
        <YAxis domain={[0, 100]} stroke="var(--text-secondary)" fontSize={12.5} />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Legend wrapperStyle={{ fontSize: "12.5px", paddingTop: "8px" }} />
        <Area
          type="monotone"
          dataKey="maturitySignal"
          name="Maturity Signal"
          stroke="var(--theme-accent)"
          strokeWidth={2}
          fill="url(#matFill)"
          isAnimationActive={animate}
        />
        <Area
          type="monotone"
          dataKey="reactivity"
          name="Reactivity Avg"
          stroke="var(--color-rose-400)"
          strokeWidth={2}
          fill="url(#reactFill)"
          isAnimationActive={animate}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
});

export const ExpressionChart = React.memo(function ExpressionChart({
  data,
}: {
  data: AnalyticsTimelinePoint[];
}) {
  const series = useMemo(() => downsampleSeries(data), [data]);
  const animate = series.length <= 60;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={series}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
        <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12.5} />
        <YAxis domain={[0, 100]} stroke="var(--text-secondary)" fontSize={12.5} />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Legend wrapperStyle={{ fontSize: "12.5px", paddingTop: "8px" }} />
        <Line type="monotone" dataKey="restraint" name="Restraint" stroke="var(--theme-accent)" strokeWidth={2.2} dot={false} isAnimationActive={animate} />
        <Line type="monotone" dataKey="overExplaining" name="Over-Explaining" stroke="#c59b7c" strokeWidth={1.6} dot={false} isAnimationActive={animate} />
        <Line type="monotone" dataKey="defensiveness" name="Defensiveness" stroke="#c88e7f" strokeWidth={1.6} dot={false} isAnimationActive={animate} />
        <Line type="monotone" dataKey="hedging" name="Hedging" stroke="#d9c2a5" strokeWidth={1.5} dot={false} isAnimationActive={animate} />
        <Line type="monotone" dataKey="blameShifting" name="Blame-Shifting" stroke="#a99bb2" strokeWidth={1.5} dot={false} isAnimationActive={animate} />
      </LineChart>
    </ResponsiveContainer>
  );
});

export const OuraCorrelationChart = React.memo(function OuraCorrelationChart({
  data,
}: {
  data: SleepCorrelationPoint[];
}) {
  const series = useMemo(() => downsampleSeries(data), [data]);
  const animate = series.length <= 60;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={series}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
        <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={11} />
        <YAxis yAxisId="left" domain={[0, 100]} stroke="var(--color-cyan-300)" fontSize={11} />
        <YAxis yAxisId="right" orientation="right" domain={[0, 10]} stroke="var(--color-rose-400)" fontSize={11} />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Legend wrapperStyle={{ fontSize: "11px" }} />
        <Bar
          yAxisId="left"
          dataKey="sleepScore"
          name="Sleep Score"
          fill="var(--theme-accent-soft)"
          stroke="var(--color-cyan-300)"
          radius={[6, 6, 0, 0]}
          barSize={24}
          isAnimationActive={animate}
        />
        <Line
          yAxisId="left"
          type="monotone"
          dataKey="hrvMs"
          name="HRV (ms)"
          stroke="var(--theme-accent)"
          strokeWidth={2}
          isAnimationActive={animate}
        />
        <Line
          yAxisId="right"
          type="monotone"
          dataKey="anxiety"
          name="Anxiety (1-10)"
          stroke="var(--color-rose-400)"
          strokeWidth={2.2}
          isAnimationActive={animate}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
});

export const SomaticTensionBarChart = React.memo(function SomaticTensionBarChart({
  data,
}: {
  data: TensionBarPoint[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical">
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="name"
          width={118}
          stroke="var(--text-secondary)"
          fontSize={11}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        <Bar
          dataKey="totalIntensity"
          name="Cumulative Intensity"
          fill="#c59b7c"
          radius={[0, 6, 6, 0]}
          barSize={14}
          isAnimationActive={data.length <= 20}
        />
      </BarChart>
    </ResponsiveContainer>
  );
});
