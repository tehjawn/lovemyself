"use client";

import React from "react";
import {
  Area,
  AreaChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function CalmRadarChart({
  data,
  angleKey,
  showPrevious = false,
  outerRadius = "62%",
  tickFontSize = 12,
  hideNumericValues = false,
}: {
  data: Record<string, string | number | null>[];
  angleKey: string;
  showPrevious?: boolean;
  outerRadius?: string;
  tickFontSize?: number;
  hideNumericValues?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart
        data={data}
        cx="50%"
        cy="50%"
        outerRadius={outerRadius}
        margin={{ top: 16, right: 48, bottom: 16, left: 48 }}
      >
        <PolarGrid stroke="var(--border-strong)" strokeOpacity={0.55} />
        <PolarAngleAxis
          dataKey={angleKey}
          tick={{ fill: "var(--text-secondary)", fontSize: tickFontSize }}
        />
        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
        <Tooltip
          formatter={(value, name) => {
            const num = Number(value);
            if (hideNumericValues && Number.isFinite(num)) {
              return [bandLabelForScore(num), name];
            }
            return [value, name];
          }}
          contentStyle={{
            backgroundColor: "var(--tooltip-bg)",
            border: "1px solid var(--tooltip-border)",
            borderRadius: "12px",
            fontSize: "12px",
            color: "var(--tooltip-text)",
          }}
        />
        {showPrevious && (
          <Radar
            name="Previous"
            dataKey="previous"
            stroke="var(--theme-accent-muted)"
            strokeWidth={1}
            strokeOpacity={0.28}
            strokeDasharray="2 4"
            fill="var(--theme-accent-muted)"
            fillOpacity={0.025}
          />
        )}
        <Radar
          name="Current"
          dataKey="score"
          stroke="var(--theme-accent)"
          strokeWidth={1.8}
          fill="var(--theme-accent)"
          fillOpacity={0.24}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}

function bandLabelForScore(val: number): string {
  if (val >= 75) return "Rooted";
  if (val >= 58) return "Steady";
  if (val >= 40) return "Growing";
  return "Tender";
}

export function CalmSparklineChart({
  data,
  gradientId,
  seriesName = "Steadiness",
  showYAxis = false,
  showDots = true,
  hideNumericValues = false,
}: {
  data: { label: string; score: number }[];
  gradientId: string;
  seriesName?: string;
  showYAxis?: boolean;
  showDots?: boolean;
  hideNumericValues?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: showYAxis ? 0 : 12 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--theme-accent)" stopOpacity={0.28} />
            <stop offset="95%" stopColor="var(--theme-accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="label"
          stroke="var(--text-muted)"
          fontSize={11}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          padding={{ left: 6, right: 6 }}
        />
        <YAxis
          hide={!showYAxis || hideNumericValues}
          domain={[0, 100]}
          stroke="var(--text-muted)"
          fontSize={11}
          tickLine={false}
          axisLine={false}
          width={showYAxis && !hideNumericValues ? 30 : 0}
        />
        <Tooltip
          formatter={(value) => {
            const num = Number(value);
            if (hideNumericValues && Number.isFinite(num)) {
              return [bandLabelForScore(num), seriesName];
            }
            return [value, seriesName];
          }}
          contentStyle={{
            backgroundColor: "var(--tooltip-bg)",
            border: "1px solid var(--tooltip-border)",
            borderRadius: "10px",
            fontSize: "12px",
            color: "var(--tooltip-text)",
          }}
        />
        <Area
          type="monotone"
          dataKey="score"
          name={seriesName}
          stroke="var(--theme-accent)"
          strokeWidth={2}
          dot={showDots ? { r: 3, fill: "var(--theme-accent)", strokeWidth: 0 } : false}
          activeDot={{ r: 4.5, fill: "var(--theme-accent)" }}
          fill={`url(#${gradientId})`}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
