"use client";

import type { MarkerStatus } from "@/types/mirror";

export const STATUS_META: Record<
  MarkerStatus,
  {
    label: string;
    dotClass: string;
    pillClass: string;
    hex: string;
    description: string;
  }
> = {
  strong: {
    label: "Strong",
    dotClass: "bg-emerald-400",
    pillClass: "bg-emerald-500/12 text-emerald-200 border-emerald-400/25",
    hex: "#9ba88e",
    description: "Locked in — reliable baseline strength",
  },
  building: {
    label: "Building",
    dotClass: "bg-amber-300",
    pillClass: "bg-amber-500/12 text-amber-200 border-amber-400/25",
    hex: "#d9c2a5",
    description: "Actively strengthening with steady reps",
  },
  focus: {
    label: "Focus",
    dotClass: "bg-rose-400",
    pillClass: "bg-rose-500/12 text-rose-200 border-rose-400/28",
    hex: "#c88e7f",
    description: "Current high-leverage growth edge",
  },
  therapy: {
    label: "Therapy",
    dotClass: "bg-violet-400",
    pillClass: "bg-violet-500/12 text-violet-200 border-violet-400/25",
    hex: "#a99bb2",
    description: "Deep unpacking in a safe therapeutic room",
  },
};

export function StatusPill({
  status,
  compact = false,
}: {
  status: MarkerStatus;
  compact?: boolean;
}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border font-medium tracking-tight ${
        compact ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-xs"
      } ${meta.pillClass}`}
    >
      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}
