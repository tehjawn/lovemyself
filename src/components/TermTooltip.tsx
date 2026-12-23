"use client";

import React, { useState } from "react";

interface Props {
  children: React.ReactNode;
  definition: string;
  title?: string;
  className?: string;
}

/**
 * Whisper-subtle dotted underline with a calm floating tooltip on hover or keyboard focus.
 * Keeps copy concise while letting the user peek plain-English meaning on demand.
 */
export function TermTooltip({ children, definition, title, className = "" }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <span
      tabIndex={0}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      className={`relative inline-flex items-center border-b border-dotted border-zinc-500/65 hover:border-zinc-300 cursor-help transition-colors focus:outline-none ${className}`}
    >
      {children}

      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute left-1/2 bottom-full z-50 mb-2.5 w-60 -translate-x-1/2 rounded-xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] px-3.5 py-2.5 text-left shadow-xl backdrop-blur-md"
        >
          {title && (
            <span className="block text-[11px] font-medium text-[var(--text-primary)] mb-1">
              {title}
            </span>
          )}
          <span className="block text-[11px] leading-relaxed text-[var(--text-secondary)] font-normal">
            {definition}
          </span>
        </span>
      )}
    </span>
  );
}
