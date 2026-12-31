"use client";

import React from "react";
import {
  Anchor,
  Brain,
  Compass,
  Ear,
  Eye,
  Feather,
  GitFork,
  HeartHandshake,
  Link2,
  MessageCircleHeart,
  MessageSquare,
  RefreshCw,
  Scale,
  Shield,
  Sparkles,
  Triangle,
  Users,
  Waves,
  Wind,
} from "lucide-react";
import type { DimensionId } from "@/modules/assessment/types";
import type { FrameworkIconKey } from "@/modules/assessment/frameworks";

export function DimensionIcon({
  dimension,
  className = "h-3.5 w-3.5",
  strokeWidth = 1.6,
}: {
  dimension: DimensionId;
  className?: string;
  strokeWidth?: number;
}) {
  switch (dimension) {
    case "ownership":
      return <Anchor className={className} strokeWidth={strokeWidth} />;
    case "autonomy":
      return <Feather className={className} strokeWidth={strokeWidth} />;
    case "deescalation":
      return <Wind className={className} strokeWidth={strokeWidth} />;
    case "non_reactive":
      return <Ear className={className} strokeWidth={strokeWidth} />;
    case "direct_expression":
      return <MessageSquare className={className} strokeWidth={strokeWidth} />;
    case "repair":
      return <HeartHandshake className={className} strokeWidth={strokeWidth} />;
  }
}

export function FrameworkIcon({
  id,
  className = "h-3.5 w-3.5",
}: {
  id: FrameworkIconKey;
  className?: string;
}) {
  switch (id) {
    case "gottman":
      return <HeartHandshake className={className} />;
    case "attachment":
      return <Link2 className={className} />;
    case "bowen":
      return <GitFork className={className} />;
    case "nvc":
      return <MessageCircleHeart className={className} />;
    case "dbt":
      return <Scale className={className} />;
    case "act":
      return <Compass className={className} />;
    case "eft":
      return <RefreshCw className={className} />;
    case "cbt":
      return <Brain className={className} />;
    case "polyvagal":
      return <Waves className={className} />;
    case "karpman":
      return <Triangle className={className} />;
    case "mbt":
      return <Eye className={className} />;
    case "self_compassion":
      return <Sparkles className={className} />;
    case "ta":
      return <Users className={className} />;
    case "ifs":
      return <Shield className={className} />;
  }
}

/** Crisp hand-mirror outline with diagonal glass reflection & 4-point sparkle */
export function MirrorSparkleIcon({
  className = "h-3.5 w-3.5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {/* Oval mirror frame + short handle */}
      <ellipse cx={10.2} cy={10} rx={5.8} ry={7.1} />
      <path d="M 10.2 17.1 L 10.2 21.5" />
      <path d="M 8.2 21.5 L 12.2 21.5" />
      {/* Subtle diagonal glass reflection sheen */}
      <path d="M 7.6 7.4 L 10.6 10.4" opacity={0.8} />
      <path d="M 8.2 11.4 L 9.8 13" opacity={0.65} />
      {/* 4-point sparkle at upper-right */}
      <path d="M 19 3.2 L 19.6 5.4 L 21.8 6 L 19.6 6.6 L 19 8.8 L 18.4 6.6 L 16.2 6 L 18.4 5.4 Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
