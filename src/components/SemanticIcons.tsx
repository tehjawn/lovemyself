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
}: {
  dimension: DimensionId;
  className?: string;
}) {
  switch (dimension) {
    case "ownership":
      return <Anchor className={className} />;
    case "autonomy":
      return <Feather className={className} />;
    case "deescalation":
      return <Wind className={className} />;
    case "non_reactive":
      return <Ear className={className} />;
    case "direct_expression":
      return <MessageSquare className={className} />;
    case "repair":
      return <HeartHandshake className={className} />;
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
