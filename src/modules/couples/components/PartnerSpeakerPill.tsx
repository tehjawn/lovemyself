"use client";

import React from "react";
import { motion } from "framer-motion";
import { SPRING_PILL } from "@/lib/motion";
import {
  formatPartnerLabels,
  type PartnerSpeaker,
  type PersonalNames,
} from "@/lib/appSpace";
import { sfx } from "@/lib/sfx";

export function PartnerSpeakerPill({
  value,
  onChange,
  names,
  layoutPrefix = "speaker",
  prefixLabel,
}: {
  value: PartnerSpeaker;
  onChange: (next: PartnerSpeaker) => void;
  names: PersonalNames;
  layoutPrefix?: string;
  prefixLabel?: string;
}) {
  const labels = formatPartnerLabels(names);
  const options: { id: PartnerSpeaker; label: string }[] = [
    { id: "partner_a", label: labels.me },
    { id: "partner_b", label: labels.partner },
    { id: "together", label: "Together" },
  ];

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      {prefixLabel && <span className="text-xs text-zinc-500">{prefixLabel}</span>}
      <div
        role="radiogroup"
        aria-label={prefixLabel || "Who is sharing"}
        className="inline-flex h-9 items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1 text-xs shrink-0"
      >
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                onChange(opt.id);
                sfx.tick(520);
              }}
              className={`relative inline-flex h-7 items-center justify-center rounded-full px-3 font-medium transition-colors cursor-pointer ${
                active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {active && (
                <motion.span
                  layoutId={`${layoutPrefix}-pill`}
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-full bg-zinc-100"
                />
              )}
              <span className="relative z-10">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
