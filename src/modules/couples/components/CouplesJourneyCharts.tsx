"use client";

import React from "react";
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

const TOOLTIP_STYLE = {
  backgroundColor: "var(--tooltip-bg)",
  border: "1px solid var(--tooltip-border)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "var(--tooltip-text)",
};

export interface CouplesAssessmentPoint {
  label: string;
  overall: number;
  safety: number;
  communication: number;
  repair: number;
}

export interface CouplesPulsePoint {
  label: string;
  connection: number;
}

export const CouplesAssessmentChart = React.memo(function CouplesAssessmentChart({
  data,
}: {
  data: CouplesAssessmentPoint[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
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
  );
});

const CONNECTION_TICK_LABELS: Record<number, string> = {
  1: "Distant",
  2: "Tender",
  3: "Steady",
  4: "Warm",
  5: "Close",
};

export const CouplesPulseChart = React.memo(function CouplesPulseChart({
  data,
}: {
  data: CouplesPulsePoint[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <defs>
          <linearGradient id="usConnGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#99a78d" stopOpacity={0.32} />
            <stop offset="95%" stopColor="#99a78d" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
        <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
        <YAxis
          domain={[1, 5]}
          ticks={[1, 3, 5]}
          tickFormatter={(v) => CONNECTION_TICK_LABELS[Number(v)] ?? ""}
          stroke="var(--text-secondary)"
          fontSize={11}
          width={52}
        />
        <Tooltip
          formatter={(value) => [
            CONNECTION_TICK_LABELS[Math.round(Number(value))] ?? String(value),
            "Connection",
          ]}
          contentStyle={TOOLTIP_STYLE}
        />
        <Area
          type="monotone"
          dataKey="connection"
          name="Connection"
          stroke="#99a78d"
          strokeWidth={2}
          fill="url(#usConnGrad)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
});
