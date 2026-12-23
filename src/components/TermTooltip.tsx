"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface Props {
  children: React.ReactNode;
  definition: string;
  title?: string;
  className?: string;
}

/**
 * Whisper-subtle dotted underline with a portaled, viewport-clamped floating tooltip
 * on hover or keyboard focus — immune to overflow-hidden drawer/card clipping.
 */
export function TermTooltip({ children, definition, title, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);

  const updatePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = 248;
    const margin = 12;
    const centerLeft = rect.left + rect.width / 2 - tooltipWidth / 2;
    const left = Math.max(margin, Math.min(window.innerWidth - tooltipWidth - margin, centerLeft));

    // Flip downward when close to top of viewport
    if (rect.top < 130) {
      setPos({ top: rect.bottom + 8, left });
    } else {
      setPos({ bottom: window.innerHeight - rect.top + 8, left });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePos();
    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    return () => {
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("resize", updatePos);
    };
  }, [open, updatePos]);

  return (
    <span
      ref={triggerRef}
      tabIndex={0}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      className={`inline-flex items-center border-b border-dotted border-zinc-500/75 hover:border-zinc-300 cursor-help transition-colors focus:outline-none ${className}`}
    >
      {children}

      {open &&
        pos &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            role="tooltip"
            style={{
              position: "fixed",
              left: pos.left,
              top: pos.top,
              bottom: pos.bottom,
            }}
            className="pointer-events-none z-[85] w-[248px] rounded-xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] px-3.5 py-2.5 text-left shadow-xl"
          >
            {title && (
              <span className="block text-[11px] font-medium text-[var(--text-primary)] mb-1">
                {title}
              </span>
            )}
            <span className="block text-[11px] leading-relaxed text-[var(--text-secondary)] font-normal">
              {definition}
            </span>
          </span>,
          document.body
        )}
    </span>
  );
}
