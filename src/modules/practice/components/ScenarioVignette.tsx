"use client";

import React from "react";
import type { DimensionId } from "@/modules/assessment/types";

interface ScenarioVignetteProps {
  scenarioId: string;
  dimension: DimensionId;
  size?: "sm" | "md";
  className?: string;
}

const SAGE = "var(--color-emerald-400)";
const AMBER = "var(--color-amber-300)";
const CLAY = "var(--color-rose-300)";
const SLATE = "var(--color-cyan-300)";

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.65,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const FINE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.15,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function Wash({
  cx = 90,
  cy = 58,
  rx = 54,
  ry = 34,
  color = SAGE,
}: {
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
  color?: string;
}) {
  return (
    <ellipse
      cx={cx}
      cy={cy}
      rx={rx}
      ry={ry}
      fill={color}
      fillOpacity={0.11}
      stroke="none"
    />
  );
}

function Ground({ y = 92 }: { y?: number }) {
  return (
    <path
      d={`M 26 ${y} Q 68 ${y - 2} 102 ${y + 0.8} T 154 ${y - 0.5}`}
      {...FINE}
      opacity={0.28}
    />
  );
}

function Frames({
  f1,
  f2,
  f3,
}: {
  f1: React.ReactNode;
  f2: React.ReactNode;
  f3: React.ReactNode;
}) {
  return (
    <>
      <g className="scenario-sketch-frame pattern-frame-1">{f1}</g>
      <g className="scenario-sketch-frame pattern-frame-2">{f2}</g>
      <g className="scenario-sketch-frame pattern-frame-3">{f3}</g>
    </>
  );
}

function renderScene(scenarioId: string, dimension: DimensionId): React.ReactNode {
  switch (scenarioId) {
    // 1. The Kitchen Comment: sink basin, stacked pan & gentle 3-frame steam + droplet
    case "kitchen-comment":
      return (
        <>
          <Wash cx={92} cy={58} rx={56} ry={34} color={SAGE} />
          <Ground y={93} />
          {/* Sink & counter */}
          <path d="M 38 78 L 142 78" {...STROKE} opacity={0.55} />
          <path d="M 52 78 C 52 90, 128 90, 128 78" {...STROKE} />
          {/* Faucet */}
          <path d="M 118 78 L 118 46 C 118 35, 102 35, 102 44" {...STROKE} />
          <path d="M 113 62 L 123 62" {...FINE} />
          {/* Pan resting in sink */}
          <path d="M 58 76 C 60 66, 98 66, 100 76 Z" {...STROKE} />
          <path d="M 58 72 L 36 65" {...STROKE} />
          <Frames
            f1={
              <>
                <path d="M 72 60 C 69 53, 76 47, 73 40" stroke={SAGE} strokeWidth={1.5} fill="none" strokeLinecap="round" />
                <path d="M 86 58 C 83 51, 90 45, 87 38" stroke={AMBER} strokeWidth={1.3} fill="none" strokeLinecap="round" opacity={0.85} />
                <circle cx={102} cy={51} r={1.6} fill={SLATE} opacity={0.85} />
              </>
            }
            f2={
              <>
                <path d="M 73 57 C 77 50, 70 43, 74 35" stroke={SAGE} strokeWidth={1.5} fill="none" strokeLinecap="round" />
                <path d="M 87 55 C 91 48, 84 41, 88 34" stroke={AMBER} strokeWidth={1.3} fill="none" strokeLinecap="round" opacity={0.85} />
                <circle cx={102} cy={60} r={1.6} fill={SLATE} opacity={0.85} />
              </>
            }
            f3={
              <>
                <path d="M 71 58 C 68 50, 75 44, 71 36" stroke={SAGE} strokeWidth={1.5} fill="none" strokeLinecap="round" />
                <path d="M 85 57 C 82 49, 89 43, 85 36" stroke={AMBER} strokeWidth={1.3} fill="none" strokeLinecap="round" opacity={0.85} />
                <path d="M 98 69 Q 102 66 106 69" stroke={SLATE} strokeWidth={1.2} fill="none" strokeLinecap="round" opacity={0.7} />
              </>
            }
          />
        </>
      );

    // 2. The Cold Morning After: two coffee mugs sitting apart on a quiet morning table
    case "cold-morning-after":
      return (
        <>
          <Wash cx={90} cy={58} rx={58} ry={34} color={AMBER} />
          <Ground y={92} />
          {/* Left mug */}
          <path d="M 48 62 L 49 84 C 49 88, 73 88, 73 84 L 74 62 Z" {...STROKE} />
          <path d="M 48 62 Q 61 65 74 62" {...FINE} opacity={0.6} />
          <path d="M 48 67 C 40 67, 40 79, 49 79" {...STROKE} />
          {/* Right mug */}
          <path d="M 106 62 L 107 84 C 107 88, 131 88, 131 84 L 132 62 Z" {...STROKE} />
          <path d="M 106 62 Q 119 65 132 62" {...FINE} opacity={0.6} />
          <path d="M 132 67 C 140 67, 140 79, 131 79" {...STROKE} />
          {/* Quiet morning sun arc */}
          <path d="M 78 34 Q 90 25 102 34" stroke={AMBER} strokeWidth={1.3} fill="none" strokeLinecap="round" opacity={0.55} />
          <Frames
            f1={
              <>
                <path d="M 59 55 C 56 48, 63 43, 60 36" stroke={SAGE} strokeWidth={1.45} fill="none" strokeLinecap="round" />
                <path d="M 118 55 C 115 48, 122 43, 119 36" stroke={AMBER} strokeWidth={1.45} fill="none" strokeLinecap="round" />
              </>
            }
            f2={
              <>
                <path d="M 61 53 C 65 46, 58 40, 62 33" stroke={SAGE} strokeWidth={1.45} fill="none" strokeLinecap="round" />
                <path d="M 120 53 C 124 46, 117 40, 121 33" stroke={AMBER} strokeWidth={1.45} fill="none" strokeLinecap="round" />
                <path d="M 82 76 Q 90 73 98 76" stroke={SAGE} strokeWidth={1.2} strokeDasharray="2 3" fill="none" opacity={0.65} />
              </>
            }
            f3={
              <>
                <path d="M 60 54 C 57 46, 65 41, 61 34" stroke={SAGE} strokeWidth={1.45} fill="none" strokeLinecap="round" />
                <path d="M 119 54 C 116 46, 124 41, 120 34" stroke={AMBER} strokeWidth={1.45} fill="none" strokeLinecap="round" />
                <path d="M 80 76 Q 90 72 100 76" stroke={SAGE} strokeWidth={1.25} fill="none" opacity={0.75} />
              </>
            }
          />
        </>
      );

    // 3. The Stinging Joke: speech bubble with tiny prickle softening beside quiet teacup
    case "stinging-joke":
      return (
        <>
          <Wash cx={92} cy={56} rx={54} ry={33} color={CLAY} />
          <Ground y={92} />
          {/* Speech bubble */}
          <path d="M 46 34 C 46 25, 114 25, 114 34 L 114 55 C 114 63, 76 63, 66 63 L 54 71 L 56 62 C 49 61, 46 58, 46 55 Z" {...STROKE} />
          <path d="M 60 42 L 88 42" {...FINE} opacity={0.65} />
          <path d="M 60 50 L 79 50" {...FINE} opacity={0.45} />
          {/* Small cup on right */}
          <path d="M 114 73 L 116 86 C 116 89, 134 89, 134 86 L 136 73 Z" {...STROKE} />
          <path d="M 135 76 C 141 76, 141 83, 134 83" {...FINE} />
          <Frames
            f1={
              <>
                <path d="M 96 42 L 101 37 M 102 45 L 107 44 M 98 49 L 103 52" stroke={CLAY} strokeWidth={1.5} strokeLinecap="round" />
              </>
            }
            f2={
              <>
                <path d="M 97 43 L 100 39 M 102 45 L 106 45 M 99 48 L 102 51" stroke={AMBER} strokeWidth={1.45} strokeLinecap="round" />
                <circle cx={125} cy={65} r={1.4} fill={SAGE} opacity={0.7} />
              </>
            }
            f3={
              <>
                <circle cx={99} cy={45} r={3.5} stroke={SAGE} strokeWidth={1.45} fill="none" />
                <path d="M 124 67 C 122 61, 128 57, 125 52" stroke={SAGE} strokeWidth={1.3} fill="none" strokeLinecap="round" />
              </>
            }
          />
        </>
      );

    // 4. The Slow Reply: phone resting face-up + 3-frame waiting dots & calm clock
    case "slow-reply":
      return (
        <>
          <Wash cx={90} cy={56} rx={54} ry={33} color={SLATE} />
          <Ground y={93} />
          {/* Phone */}
          <rect x={54} y={32} width={38} height={58} rx={7} {...STROKE} />
          <path d="M 68 38 L 78 38" {...FINE} opacity={0.5} />
          <path d="M 69 84 L 77 84" {...FINE} opacity={0.5} />
          {/* Sent bubble on phone */}
          <rect x={63} y={46} width={22} height={9} rx={4} stroke={SAGE} strokeWidth={1.25} fill="none" />
          {/* Quiet wall clock */}
          <circle cx={124} cy={54} r={17} {...STROKE} />
          <circle cx={124} cy={54} r={1.3} fill="currentColor" />
          <Frames
            f1={
              <>
                <circle cx={64} cy={66} r={1.8} fill={AMBER} />
                <circle cx={71} cy={66} r={1.5} fill={AMBER} opacity={0.35} />
                <circle cx={78} cy={66} r={1.5} fill={AMBER} opacity={0.2} />
                <path d="M 124 54 L 124 44 M 124 54 L 131 54" stroke={SLATE} strokeWidth={1.5} strokeLinecap="round" />
              </>
            }
            f2={
              <>
                <circle cx={64} cy={66} r={1.5} fill={AMBER} opacity={0.45} />
                <circle cx={71} cy={66} r={1.8} fill={AMBER} />
                <circle cx={78} cy={66} r={1.5} fill={AMBER} opacity={0.35} />
                <path d="M 124 54 L 127 45 M 124 54 L 131 55" stroke={SLATE} strokeWidth={1.5} strokeLinecap="round" />
              </>
            }
            f3={
              <>
                <circle cx={64} cy={66} r={1.5} fill={AMBER} opacity={0.3} />
                <circle cx={71} cy={66} r={1.5} fill={AMBER} opacity={0.45} />
                <circle cx={78} cy={66} r={1.8} fill={AMBER} />
                <path d="M 124 54 L 130 47 M 124 54 L 131 56" stroke={SLATE} strokeWidth={1.5} strokeLinecap="round" />
              </>
            }
          />
        </>
      );

    // 5. Voices Rising at 10 PM: moonlit window + jagged waves softening into calm ripples
    case "voices-rising":
      return (
        <>
          <Wash cx={90} cy={56} rx={56} ry={34} color={CLAY} />
          <Ground y={93} />
          {/* Crescent moon + night stars */}
          <path d="M 134 31 A 10 10 0 1 1 122 44 A 8 8 0 1 0 134 31 Z" stroke={AMBER} strokeWidth={1.45} fill="none" strokeLinejoin="round" />
          <circle cx={114} cy={29} r={1.1} fill={AMBER} opacity={0.65} />
          <circle cx={143} cy={46} r={1.1} fill={AMBER} opacity={0.5} />
          {/* Two grounded silhouettes / pillars */}
          <circle cx={52} cy={66} r={5} {...STROKE} />
          <path d="M 44 86 C 44 77, 60 77, 60 86" {...STROKE} />
          <circle cx={128} cy={66} r={5} {...STROKE} />
          <path d="M 120 86 C 120 77, 136 77, 136 86" {...STROKE} />
          <Frames
            f1={
              <path d="M 65 66 L 73 56 L 81 74 L 90 54 L 99 73 L 107 58 L 115 66" stroke={CLAY} strokeWidth={1.65} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            }
            f2={
              <path d="M 65 66 Q 74 58 82 66 T 98 66 T 115 66" stroke={AMBER} strokeWidth={1.6} fill="none" strokeLinecap="round" />
            }
            f3={
              <path d="M 65 66 Q 78 62 90 66 T 115 66" stroke={SAGE} strokeWidth={1.6} fill="none" strokeLinecap="round" />
            }
          />
        </>
      );

    // 6. The Snappy Evening: warm table lamp over teacup + drifting olive leaf
    case "snappy-evening":
      return (
        <>
          <Wash cx={92} cy={58} rx={56} ry={34} color={AMBER} />
          <Ground y={93} />
          {/* Cozy lamp */}
          <path d="M 52 38 L 76 38 L 83 56 L 45 56 Z" {...STROKE} />
          <path d="M 64 56 L 64 89" {...STROKE} />
          <path d="M 54 89 L 74 89" {...STROKE} />
          {/* Teacup */}
          <path d="M 104 74 L 106 88 C 106 91, 124 91, 124 88 L 126 74 Z" {...STROKE} />
          <path d="M 125 77 C 131 77, 131 84, 124 84" {...FINE} />
          <Frames
            f1={
              <>
                <path d="M 50 61 L 46 69 M 78 61 L 82 69" stroke={AMBER} strokeWidth={1.2} strokeLinecap="round" opacity={0.55} />
                <path d="M 110 42 C 116 37, 123 39, 121 45 C 117 48, 111 46, 110 42 Z" stroke={SAGE} strokeWidth={1.45} fill="none" />
              </>
            }
            f2={
              <>
                <path d="M 50 61 L 45 71 M 78 61 L 83 71" stroke={AMBER} strokeWidth={1.3} strokeLinecap="round" opacity={0.75} />
                <path d="M 104 53 C 110 49, 117 51, 115 57 C 110 59, 105 57, 104 53 Z" stroke={SAGE} strokeWidth={1.45} fill="none" />
              </>
            }
            f3={
              <>
                <path d="M 50 61 L 47 68 M 78 61 L 81 68" stroke={AMBER} strokeWidth={1.2} strokeLinecap="round" opacity={0.5} />
                <path d="M 112 63 C 118 59, 124 62, 122 67 C 117 69, 113 67, 112 63 Z" stroke={SAGE} strokeWidth={1.45} fill="none" />
              </>
            }
          />
        </>
      );

    // 7. The Missed Detail: open laptop + fluttering paper note & checkmark
    case "missed-detail":
      return (
        <>
          <Wash cx={90} cy={58} rx={54} ry={33} color={SLATE} />
          <Ground y={93} />
          {/* Laptop */}
          <rect x={48} y={40} width={58} height={38} rx={4} {...STROKE} />
          <path d="M 38 78 L 116 78 L 111 85 L 43 85 Z" {...STROKE} />
          <path d="M 58 52 L 90 52 M 58 60 L 82 60" {...FINE} opacity={0.55} />
          <Frames
            f1={
              <>
                <rect x={115} y={46} width={22} height={24} rx={2} stroke={AMBER} strokeWidth={1.5} fill="none" transform="rotate(-6 126 58)" />
                <path d="M 121 56 L 131 56" stroke={AMBER} strokeWidth={1.2} strokeLinecap="round" />
              </>
            }
            f2={
              <>
                <rect x={116} y={43} width={22} height={24} rx={2} stroke={AMBER} strokeWidth={1.5} fill="none" transform="rotate(3 127 55)" />
                <path d="M 122 55 L 126 59 L 133 51" stroke={SAGE} strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </>
            }
            f3={
              <>
                <rect x={115} y={47} width={22} height={24} rx={2} stroke={SAGE} strokeWidth={1.5} fill="none" transform="rotate(-2 126 59)" />
                <path d="M 121 59 L 125 63 L 133 54" stroke={SAGE} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </>
            }
          />
        </>
      );

    // 8. The Forgotten Errand: grocery tote & fluttering reminder list
    case "forgotten-errand":
      return (
        <>
          <Wash cx={90} cy={58} rx={54} ry={33} color={AMBER} />
          <Ground y={93} />
          {/* Tote bag */}
          <path d="M 56 48 L 96 48 L 100 88 L 52 88 Z" {...STROKE} />
          <path d="M 65 48 C 65 34, 87 34, 87 48" {...STROKE} />
          {/* List card */}
          <rect x={108} y={50} width={26} height={34} rx={3} {...STROKE} />
          <path d="M 114 60 L 128 60 M 114 68 L 126 68 M 114 76 L 124 76" {...FINE} opacity={0.6} />
          <Frames
            f1={<path d="M 118 44 Q 124 38 131 43" stroke={AMBER} strokeWidth={1.5} fill="none" strokeLinecap="round" />}
            f2={<path d="M 118 42 Q 125 35 133 40" stroke={CLAY} strokeWidth={1.5} fill="none" strokeLinecap="round" />}
            f3={<path d="M 118 44 Q 123 39 129 45" stroke={SAGE} strokeWidth={1.5} fill="none" strokeLinecap="round" />}
          />
        </>
      );

    // 9. Running Twenty Minutes Late: ticking clock & two dinner glasses
    case "late-arrival":
      return (
        <>
          <Wash cx={90} cy={56} rx={54} ry={34} color={CLAY} />
          <Ground y={93} />
          {/* Clock */}
          <circle cx={66} cy={54} r={21} {...STROKE} />
          <circle cx={66} cy={54} r={1.5} fill="currentColor" />
          {/* Two glasses */}
          <path d="M 108 58 L 122 58 C 122 70, 108 70, 108 58 Z M 115 69 L 115 88 M 109 88 L 121 88" {...STROKE} />
          <path d="M 130 58 L 144 58 C 144 70, 130 70, 130 58 Z M 137 69 L 137 88 M 131 88 L 143 88" {...STROKE} opacity={0.7} />
          <Frames
            f1={<path d="M 66 54 L 66 41 M 66 54 L 77 54" stroke={AMBER} strokeWidth={1.6} strokeLinecap="round" />}
            f2={<path d="M 66 54 L 67 41 M 66 54 L 76 60" stroke={CLAY} strokeWidth={1.6} strokeLinecap="round" />}
            f3={<path d="M 66 54 L 68 41 M 66 54 L 72 64" stroke={SAGE} strokeWidth={1.6} strokeLinecap="round" />}
          />
        </>
      );

    // 10. Different Weekend Ideas: split signpost (mountains vs cozy home mug)
    case "different-weekend":
      return (
        <>
          <Wash cx={90} cy={56} rx={56} ry={34} color={SAGE} />
          <Ground y={93} />
          {/* Center signpost */}
          <path d="M 90 30 L 90 91" {...STROKE} />
          <path d="M 90 38 L 54 38 L 48 44 L 54 50 L 90 50" {...STROKE} />
          <path d="M 90 54 L 126 54 L 132 60 L 126 66 L 90 66" {...STROKE} />
          {/* Tiny mountain on left */}
          <path d="M 40 89 L 54 66 L 64 80 L 70 72 L 80 89" {...FINE} stroke={SAGE} />
          {/* Tiny mug on right */}
          <path d="M 108 77 L 109 88 C 109 90, 123 90, 123 88 L 124 77 Z" {...FINE} stroke={AMBER} />
          <Frames
            f1={
              <>
                <circle cx={58} cy={58} r={2} fill={SAGE} opacity={0.75} />
                <path d="M 116 73 C 114 69, 118 66, 116 62" stroke={AMBER} strokeWidth={1.3} fill="none" strokeLinecap="round" />
              </>
            }
            f2={
              <>
                <circle cx={63} cy={56} r={2} fill={SAGE} opacity={0.9} />
                <path d="M 117 71 C 120 67, 115 64, 118 60" stroke={AMBER} strokeWidth={1.3} fill="none" strokeLinecap="round" />
              </>
            }
            f3={
              <>
                <circle cx={56} cy={57} r={1.8} fill={SAGE} opacity={0.6} />
                <path d="M 115 72 C 113 68, 118 65, 115 61" stroke={AMBER} strokeWidth={1.3} fill="none" strokeLinecap="round" />
              </>
            }
          />
        </>
      );

    // 11. Saying No to a Favor: stacked moving boxes & calm open Saturday calendar
    case "saying-no-favor":
      return (
        <>
          <Wash cx={90} cy={58} rx={54} ry={33} color={SAGE} />
          <Ground y={93} />
          {/* Moving boxes */}
          <rect x={44} y={56} width={36} height={34} rx={3} {...STROKE} />
          <path d="M 44 65 L 80 65 M 58 56 L 58 65" {...FINE} opacity={0.6} />
          <rect x={52} y={35} width={28} height={21} rx={3} {...STROKE} />
          {/* Saturday calendar */}
          <rect x={102} y={44} width={36} height={42} rx={5} {...STROKE} />
          <path d="M 102 55 L 138 55 M 112 39 L 112 48 M 128 39 L 128 48" {...STROKE} />
          <Frames
            f1={<circle cx={120} cy={70} r={7} stroke={SAGE} strokeWidth={1.5} fill="none" />}
            f2={<circle cx={120} cy={70} r={8.5} stroke={SAGE} strokeWidth={1.4} fill="none" opacity={0.85} />}
            f3={<path d="M 115 70 L 119 74 L 126 66" stroke={SAGE} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
          />
        </>
      );

    // 12. Their Bad Mood: personal raincloud on one side, calm steady sun on the other
    case "mood-weather":
      return (
        <>
          <Wash cx={90} cy={56} rx={56} ry={34} color={SLATE} />
          <Ground y={93} />
          {/* Raincloud on left */}
          <path d="M 48 62 C 42 62, 40 53, 47 51 C 48 42, 62 40, 66 47 C 74 47, 77 56, 71 62 Z" {...STROKE} />
          {/* Calm steady sun on right */}
          <circle cx={124} cy={52} r={11} stroke={AMBER} strokeWidth={1.6} fill="none" />
          <path d="M 124 34 L 124 37 M 124 67 L 124 70 M 106 52 L 109 52 M 139 52 L 142 52" stroke={AMBER} strokeWidth={1.3} strokeLinecap="round" />
          <Frames
            f1={
              <>
                <path d="M 52 68 L 50 75 M 62 71 L 60 78" stroke={SLATE} strokeWidth={1.45} strokeLinecap="round" />
                <path d="M 111 40 L 113 42 M 135 64 L 137 66" stroke={AMBER} strokeWidth={1.25} strokeLinecap="round" opacity={0.75} />
              </>
            }
            f2={
              <>
                <path d="M 50 74 L 48 81 M 60 76 L 58 83 M 69 68 L 67 74" stroke={SLATE} strokeWidth={1.45} strokeLinecap="round" />
                <path d="M 137 40 L 135 42 M 113 64 L 111 66" stroke={AMBER} strokeWidth={1.25} strokeLinecap="round" opacity={0.75} />
              </>
            }
            f3={
              <>
                <path d="M 56 69 L 54 76 M 66 73 L 64 80" stroke={SLATE} strokeWidth={1.45} strokeLinecap="round" />
                <circle cx={124} cy={52} r={14} stroke={AMBER} strokeWidth={1.1} fill="none" opacity={0.35} />
              </>
            }
          />
        </>
      );

    // 13. Wrong Turn in Traffic: highway exit curve + little car + blinking turn arrow
    case "wrong-turn-traffic":
      return (
        <>
          <Wash cx={90} cy={58} rx={56} ry={33} color={AMBER} />
          {/* Curved road */}
          <path d="M 28 84 Q 76 80 96 64 T 150 42" {...STROKE} opacity={0.45} />
          <path d="M 38 92 Q 86 88 106 72 T 156 52" {...STROKE} opacity={0.45} />
          {/* Little car */}
          <path d="M 52 74 L 58 62 L 82 62 L 90 74 Z" {...STROKE} />
          <rect x={48} y={73} width={46} height={11} rx={4} {...STROKE} />
          <circle cx={59} cy={85} r={4.2} {...STROKE} />
          <circle cx={83} cy={85} r={4.2} {...STROKE} />
          <Frames
            f1={<path d="M 116 40 L 128 40 M 123 35 L 128 40 L 123 45" stroke={AMBER} strokeWidth={1.65} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
            f2={<path d="M 118 40 L 130 40 M 125 35 L 130 40 L 125 45" stroke={SAGE} strokeWidth={1.65} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />}
            f3={<path d="M 116 40 L 128 40 M 123 35 L 128 40 L 123 45" stroke={AMBER} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.45} />}
          />
        </>
      );

    // 14. The Family Dinner Jab: dinner plate & flickering warm table candle
    case "family-dinner-jab":
      return (
        <>
          <Wash cx={90} cy={58} rx={54} ry={34} color={AMBER} />
          <Ground y={93} />
          {/* Plate & cutlery */}
          <ellipse cx={72} cy={82} rx={24} ry={8} {...STROKE} />
          <ellipse cx={72} cy={82} rx={14} ry={4.2} {...FINE} opacity={0.45} />
          <path d="M 41 72 L 41 88 M 38 72 L 38 78 M 44 72 L 44 78" {...FINE} />
          {/* Taper candle */}
          <rect x={118} y={54} width={10} height={34} rx={2} {...STROKE} />
          <path d="M 113 88 L 133 88" {...STROKE} />
          <Frames
            f1={<path d="M 123 50 C 119 45, 121 38, 123 34 C 126 38, 127 45, 123 50 Z" stroke={AMBER} strokeWidth={1.55} fill="none" />}
            f2={<path d="M 123 50 C 120 44, 123 37, 125 33 C 127 38, 126 45, 123 50 Z" stroke={AMBER} strokeWidth={1.55} fill="none" />}
            f3={<path d="M 123 50 C 119 45, 120 39, 122 35 C 125 39, 126 45, 123 50 Z" stroke={CLAY} strokeWidth={1.5} fill="none" />}
          />
        </>
      );

    // 15. The Heated Work Thread: chat window + spiky ping softening to calm lines
    case "tense-work-thread":
      return (
        <>
          <Wash cx={90} cy={56} rx={56} ry={33} color={CLAY} />
          <Ground y={93} />
          <rect x={44} y={32} width={92} height={54} rx={8} {...STROKE} />
          <path d="M 44 44 L 136 44" {...FINE} opacity={0.5} />
          <circle cx={53} cy={38} r={1.5} fill="currentColor" opacity={0.45} />
          <circle cx={60} cy={38} r={1.5} fill="currentColor" opacity={0.45} />
          <rect x={54} y={52} width={44} height={9} rx={4} {...FINE} />
          <Frames
            f1={
              <>
                <rect x={78} y={67} width={46} height={10} rx={4} stroke={CLAY} strokeWidth={1.5} fill="none" />
                <path d="M 128 54 L 133 49 M 130 58 L 135 58" stroke={CLAY} strokeWidth={1.4} strokeLinecap="round" />
              </>
            }
            f2={
              <>
                <rect x={78} y={67} width={46} height={10} rx={4} stroke={AMBER} strokeWidth={1.5} fill="none" />
                <circle cx={128} cy={55} r={2} stroke={AMBER} strokeWidth={1.3} fill="none" />
              </>
            }
            f3={
              <>
                <rect x={78} y={67} width={46} height={10} rx={4} stroke={SAGE} strokeWidth={1.5} fill="none" />
                <path d="M 86 72 L 112 72" stroke={SAGE} strokeWidth={1.3} strokeLinecap="round" />
              </>
            }
          />
        </>
      );

    // 16. Unexpected Feedback: draft page + pencil margin note & gentle spark
    case "unexpected-feedback":
      return (
        <>
          <Wash cx={90} cy={58} rx={54} ry={34} color={AMBER} />
          <Ground y={93} />
          <rect x={56} y={30} width={52} height={60} rx={4} {...STROKE} />
          <path d="M 66 44 L 96 44 M 66 54 L 94 54 M 66 64 L 88 64 M 66 74 L 84 74" {...FINE} opacity={0.55} />
          {/* Pencil */}
          <path d="M 118 76 L 136 44 L 142 47 L 124 79 L 116 82 Z" {...STROKE} />
          <Frames
            f1={<path d="M 120 34 L 120 39 M 117 36 L 123 36" stroke={AMBER} strokeWidth={1.45} strokeLinecap="round" />}
            f2={<path d="M 120 32 L 120 40 M 116 36 L 124 36" stroke={SAGE} strokeWidth={1.5} strokeLinecap="round" />}
            f3={<circle cx={120} cy={36} r={2.2} stroke={AMBER} strokeWidth={1.35} fill="none" />}
          />
        </>
      );

    // 17. Unsolicited Advice: swirling thought cloud + small megaphone pausing
    case "unsolicited-advice":
      return (
        <>
          <Wash cx={90} cy={56} rx={54} ry={33} color={SLATE} />
          <Ground y={93} />
          {/* Thought cloud */}
          <path d="M 50 68 C 44 68, 42 58, 49 56 C 50 47, 65 45, 70 52 C 78 52, 81 62, 74 68 Z" {...STROKE} />
          <circle cx={60} cy={76} r={2.4} {...FINE} />
          <circle cx={56} cy={83} r={1.5} {...FINE} />
          {/* Tiny speaker / megaphone */}
          <path d="M 106 58 L 126 48 L 126 70 L 106 62 Z" {...STROKE} />
          <path d="M 110 64 L 112 74" {...STROKE} />
          <Frames
            f1={<path d="M 132 54 Q 137 59 132 64 M 137 50 Q 144 59 137 68" stroke={AMBER} strokeWidth={1.45} fill="none" strokeLinecap="round" />}
            f2={<path d="M 132 55 Q 136 59 132 63" stroke={SAGE} strokeWidth={1.45} fill="none" strokeLinecap="round" />}
            f3={<path d="M 94 59 L 99 59" stroke={SAGE} strokeWidth={1.5} strokeLinecap="round" opacity={0.75} />}
          />
        </>
      );

    // 18. Last-Minute Plan Change: Friday calendar sheet & crescent moon
    case "changed-plans":
      return (
        <>
          <Wash cx={90} cy={56} rx={54} ry={34} color={SLATE} />
          <Ground y={93} />
          <rect x={54} y={36} width={50} height={52} rx={6} {...STROKE} />
          <path d="M 54 49 L 104 49 M 68 31 L 68 40 M 90 31 L 90 40" {...STROKE} />
          <path d="M 65 62 L 92 62 M 65 72 L 82 72" {...FINE} opacity={0.5} />
          <Frames
            f1={
              <>
                <circle cx={91} cy={72} r={5.5} stroke={AMBER} strokeWidth={1.5} fill="none" />
                <path d="M 128 42 A 9 9 0 1 1 118 54 A 7 7 0 1 0 128 42 Z" stroke={SLATE} strokeWidth={1.45} fill="none" />
              </>
            }
            f2={
              <>
                <circle cx={91} cy={72} r={6.5} stroke={SAGE} strokeWidth={1.45} fill="none" />
                <path d="M 128 40 A 9 9 0 1 1 118 52 A 7 7 0 1 0 128 40 Z" stroke={SLATE} strokeWidth={1.45} fill="none" />
              </>
            }
            f3={
              <>
                <circle cx={91} cy={72} r={5.5} stroke={SAGE} strokeWidth={1.5} fill="none" />
                <path d="M 128 42 A 9 9 0 1 1 118 54 A 7 7 0 1 0 128 42 Z" stroke={AMBER} strokeWidth={1.45} fill="none" />
              </>
            }
          />
        </>
      );

    // 19. The Quiet Imbalance: hand-drawn balance scale slowly evening out
    case "quiet-imbalance":
      return (
        <>
          <Wash cx={90} cy={58} rx={56} ry={33} color={SAGE} />
          <Ground y={93} />
          <path d="M 90 36 L 90 90 M 72 90 L 108 90" {...STROKE} />
          <Frames
            f1={
              <>
                <path d="M 50 56 L 130 42" stroke={AMBER} strokeWidth={1.65} strokeLinecap="round" />
                <path d="M 50 56 L 44 72 L 56 72 Z" {...FINE} stroke={AMBER} />
                <path d="M 130 42 L 124 58 L 136 58 Z" {...FINE} />
              </>
            }
            f2={
              <>
                <path d="M 50 52 L 130 46" stroke={SAGE} strokeWidth={1.65} strokeLinecap="round" />
                <path d="M 50 52 L 44 68 L 56 68 Z" {...FINE} stroke={SAGE} />
                <path d="M 130 46 L 124 62 L 136 62 Z" {...FINE} stroke={SAGE} />
              </>
            }
            f3={
              <>
                <path d="M 50 49 L 130 49" stroke={SAGE} strokeWidth={1.65} strokeLinecap="round" />
                <path d="M 50 49 L 44 65 L 56 65 Z" {...FINE} stroke={SAGE} />
                <path d="M 130 49 L 124 65 L 136 65 Z" {...FINE} stroke={SAGE} />
              </>
            }
          />
        </>
      );

    // 20. The Awkward Dinner Bill: fluttering restaurant receipt beside a small plate
    case "awkward-dinner-bill":
      return (
        <>
          <Wash cx={90} cy={58} rx={54} ry={33} color={AMBER} />
          <Ground y={93} />
          {/* Small plate */}
          <ellipse cx={116} cy={80} rx={22} ry={8} {...STROKE} />
          <ellipse cx={116} cy={80} rx={12} ry={4} {...FINE} opacity={0.45} />
          <Frames
            f1={
              <g transform="rotate(-3 66 58)">
                <path d="M 50 34 L 82 34 L 82 82 L 76 78 L 70 82 L 64 78 L 58 82 L 50 78 Z" {...STROKE} />
                <path d="M 57 46 L 75 46 M 57 55 L 72 55 M 57 65 L 74 65" stroke={AMBER} strokeWidth={1.3} strokeLinecap="round" />
              </g>
            }
            f2={
              <g transform="rotate(2 66 58)">
                <path d="M 50 33 L 82 33 L 82 81 L 76 77 L 70 81 L 64 77 L 58 81 L 50 77 Z" {...STROKE} />
                <path d="M 57 45 L 75 45 M 57 54 L 72 54 M 57 64 L 74 64" stroke={AMBER} strokeWidth={1.3} strokeLinecap="round" />
              </g>
            }
            f3={
              <g transform="rotate(-1 66 58)">
                <path d="M 50 34 L 82 34 L 82 82 L 76 78 L 70 82 L 64 78 L 58 82 L 50 78 Z" {...STROKE} />
                <path d="M 57 46 L 75 46 M 57 55 L 72 55 M 57 65 L 74 65" stroke={SAGE} strokeWidth={1.3} strokeLinecap="round" />
              </g>
            }
          />
        </>
      );

    // 21. Asking for Comfort: warm cradled teacup + soft glowing heart/waves
    case "asking-for-comfort":
      return (
        <>
          <Wash cx={90} cy={58} rx={54} ry={34} color={CLAY} />
          <Ground y={93} />
          {/* Warm bowl / teacup */}
          <path d="M 62 60 L 118 60 C 118 84, 62 84, 62 60 Z" {...STROKE} />
          <path d="M 74 88 L 106 88" {...STROKE} />
          <Frames
            f1={
              <>
                <path d="M 90 42 C 86 37, 81 38, 81 42 C 81 45, 90 49, 90 49 C 90 49, 99 45, 99 42 C 99 38, 94 37, 90 42 Z" stroke={CLAY} strokeWidth={1.4} fill="none" />
                <path d="M 74 52 C 72 47, 76 43, 74 38" stroke={AMBER} strokeWidth={1.3} fill="none" strokeLinecap="round" opacity={0.7} />
              </>
            }
            f2={
              <>
                <path d="M 90 40 C 86 35, 80 36, 80 40 C 80 44, 90 48, 90 48 C 90 48, 100 44, 100 40 C 100 36, 94 35, 90 40 Z" stroke={CLAY} strokeWidth={1.5} fill="none" />
                <path d="M 106 51 C 108 46, 104 42, 106 37" stroke={AMBER} strokeWidth={1.3} fill="none" strokeLinecap="round" opacity={0.75} />
              </>
            }
            f3={
              <>
                <path d="M 90 42 C 86 37, 81 38, 81 42 C 81 45, 90 49, 90 49 C 90 49, 99 45, 99 42 C 99 38, 94 37, 90 42 Z" stroke={AMBER} strokeWidth={1.45} fill="none" />
                <path d="M 76 51 C 74 45, 78 41, 76 36 M 104 52 C 106 47, 102 43, 104 38" stroke={SAGE} strokeWidth={1.25} fill="none" strokeLinecap="round" opacity={0.65} />
              </>
            }
          />
        </>
      );

    // 22. The Curt Text: phone + sharp message fading into calm paper plane
    case "brusk-text":
      return (
        <>
          <Wash cx={90} cy={56} rx={54} ry={34} color={SAGE} />
          <Ground y={93} />
          <rect x={54} y={32} width={38} height={58} rx={7} {...STROKE} />
          <path d="M 68 38 L 78 38" {...FINE} opacity={0.5} />
          <Frames
            f1={
              <>
                <path d="M 66 50 L 76 50 L 71 58 L 79 58 L 68 70" stroke={CLAY} strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M 108 56 L 132 48 L 122 66 L 118 59 Z" stroke={SAGE} strokeWidth={1.45} fill="none" strokeLinejoin="round" />
              </>
            }
            f2={
              <>
                <rect x={61} y={53} width={24} height={9} rx={4} stroke={AMBER} strokeWidth={1.4} fill="none" />
                <path d="M 112 53 L 136 45 L 126 63 L 122 56 Z" stroke={SAGE} strokeWidth={1.45} fill="none" strokeLinejoin="round" />
              </>
            }
            f3={
              <>
                <rect x={61} y={53} width={24} height={9} rx={4} stroke={SAGE} strokeWidth={1.45} fill="none" />
                <path d="M 106 58 Q 112 56 116 55" stroke={SAGE} strokeWidth={1.2} strokeDasharray="2 3" fill="none" />
                <path d="M 115 51 L 139 43 L 129 61 L 125 54 Z" stroke={SAGE} strokeWidth={1.5} fill="none" strokeLinejoin="round" />
              </>
            }
          />
        </>
      );

    // 23. Talking Over Them: dinner table with face-down phone & gentle voice arcs
    case "talking-over-them":
      return (
        <>
          <Wash cx={90} cy={58} rx={56} ry={33} color={AMBER} />
          <Ground y={93} />
          {/* Face-down phone resting quietly on table */}
          <path d="M 64 84 L 106 84 L 114 90 L 58 90 Z" {...STROKE} />
          {/* Little candle */}
          <rect x={122} y={64} width={8} height={24} rx={2} {...STROKE} />
          <Frames
            f1={
              <>
                <path d="M 54 56 Q 74 44 92 56" stroke={AMBER} strokeWidth={1.55} fill="none" strokeLinecap="round" />
                <path d="M 74 62 Q 94 50 112 62" stroke={SAGE} strokeWidth={1.45} fill="none" strokeLinecap="round" opacity={0.55} />
                <circle cx={126} cy={57} r={2.5} stroke={AMBER} strokeWidth={1.3} fill="none" />
              </>
            }
            f2={
              <>
                <path d="M 54 56 Q 74 47 92 56" stroke={AMBER} strokeWidth={1.45} fill="none" strokeLinecap="round" opacity={0.65} />
                <path d="M 74 62 Q 94 52 112 62" stroke={SAGE} strokeWidth={1.6} fill="none" strokeLinecap="round" />
                <circle cx={126} cy={56} r={2.8} stroke={AMBER} strokeWidth={1.35} fill="none" />
              </>
            }
            f3={
              <>
                <path d="M 54 57 Q 74 50 92 57" stroke={SAGE} strokeWidth={1.5} fill="none" strokeLinecap="round" />
                <path d="M 74 63 Q 94 56 112 63" stroke={SAGE} strokeWidth={1.5} fill="none" strokeLinecap="round" />
                <circle cx={126} cy={57} r={2.4} stroke={AMBER} strokeWidth={1.3} fill="none" />
              </>
            }
          />
        </>
      );

    // 24. Checking In After Tension: two phones with soft dotted bridge reconnecting
    case "after-family-clash":
      return (
        <>
          <Wash cx={90} cy={58} rx={56} ry={34} color={SAGE} />
          <Ground y={93} />
          <rect x={44} y={42} width={26} height={44} rx={5} {...STROKE} />
          <rect x={110} y={42} width={26} height={44} rx={5} {...STROKE} />
          <Frames
            f1={<path d="M 76 58 Q 90 48 104 58" stroke={AMBER} strokeWidth={1.5} strokeDasharray="3 4" fill="none" strokeLinecap="round" />}
            f2={<path d="M 76 56 Q 90 44 104 56" stroke={SAGE} strokeWidth={1.55} strokeDasharray="5 3" fill="none" strokeLinecap="round" />}
            f3={<path d="M 76 55 Q 90 43 104 55" stroke={SAGE} strokeWidth={1.65} fill="none" strokeLinecap="round" />}
          />
        </>
      );

    // Fallback vignettes by Emotional Maturity Dimension (for Custom AI Scenarios)
    default: {
      const colorByDim: Record<DimensionId, string> = {
        ownership: AMBER,
        autonomy: SLATE,
        deescalation: CLAY,
        non_reactive: SAGE,
        direct_expression: AMBER,
        repair: SAGE,
      };
      const accent = colorByDim[dimension] ?? SAGE;
      return (
        <>
          <Wash cx={90} cy={56} rx={54} ry={34} color={accent} />
          <Ground y={92} />
          {/* Two warm overlapping conversation stones / ripples */}
          <ellipse cx={74} cy={68} rx={22} ry={14} {...STROKE} />
          <ellipse cx={108} cy={62} rx={20} ry={13} {...STROKE} opacity={0.78} />
          <Frames
            f1={<path d="M 80 42 Q 90 35 100 42" stroke={accent} strokeWidth={1.5} fill="none" strokeLinecap="round" />}
            f2={<path d="M 76 39 Q 90 30 104 39" stroke={accent} strokeWidth={1.5} fill="none" strokeLinecap="round" />}
            f3={<path d="M 82 43 Q 90 37 98 43" stroke={SAGE} strokeWidth={1.5} fill="none" strokeLinecap="round" />}
          />
        </>
      );
    }
  }
}

export const ScenarioVignette = React.memo(function ScenarioVignette({
  scenarioId,
  dimension,
  size = "md",
  className = "",
}: ScenarioVignetteProps) {
  const dims =
    size === "sm"
      ? "h-12 w-20"
      : "h-[92px] w-[152px] sm:h-[104px] sm:w-[172px]";

  return (
    <div
      aria-hidden
      className={`select-none pointer-events-none inline-flex items-center justify-center text-zinc-200/85 ${dims} ${className}`}
    >
      <svg
        viewBox="0 0 180 112"
        className="h-full w-full overflow-visible"
      >
        {renderScene(scenarioId, dimension)}
      </svg>
    </div>
  );
});
