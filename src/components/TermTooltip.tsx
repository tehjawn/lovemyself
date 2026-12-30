"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getConceptById } from "@/modules/appendix/appendixData";

interface Props {
  children: React.ReactNode;
  definition: string;
  title?: string;
  cue?: string;
  className?: string;
}

/**
 * Whisper-subtle dotted underline with a portaled, viewport-clamped floating tooltip
 * on hover, keyboard focus, or touch tap - measures its real rendered height so it
 * flips below or clamps cleanly and never clips past any viewport edge.
 */
export function TermTooltip({
  children,
  definition,
  title,
  cue,
  className = "",
}: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>({
    top: 12,
    left: 12,
    ready: false,
  });
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLSpanElement | null>(null);
  const openedByTouchRef = useRef(false);

  const updatePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const margin = 12;
    const gap = 8;

    const tipRect = tooltipRef.current?.getBoundingClientRect();
    const tooltipWidth = Math.min(
      tipRect?.width && tipRect.width > 0 ? tipRect.width : 264,
      window.innerWidth - margin * 2
    );
    const tooltipHeight =
      tipRect?.height && tipRect.height > 0 ? tipRect.height : 160;

    const centerLeft = rect.left + rect.width / 2 - tooltipWidth / 2;
    const left = Math.max(
      margin,
      Math.min(window.innerWidth - tooltipWidth - margin, centerLeft)
    );

    const spaceAbove = rect.top - margin;
    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const fitsAbove = spaceAbove >= tooltipHeight + gap;
    const fitsBelow = spaceBelow >= tooltipHeight + gap;

    let preferredTop: number;
    if (fitsAbove) {
      preferredTop = rect.top - gap - tooltipHeight;
    } else if (fitsBelow || spaceBelow >= spaceAbove) {
      preferredTop = rect.bottom + gap;
    } else {
      preferredTop = rect.top - gap - tooltipHeight;
    }

    const top = Math.max(
      margin,
      Math.min(window.innerHeight - tooltipHeight - margin, preferredTop)
    );

    setPos({ top, left, ready: true });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPos((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    updatePos();
  }, [open, updatePos, title, definition, cue]);

  useEffect(() => {
    if (!open) return;

    const onPointerDownOutside = (ev: PointerEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(ev.target as Node)) {
        setOpen(false);
        openedByTouchRef.current = false;
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setOpen(false);
        openedByTouchRef.current = false;
      }
    };

    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    window.addEventListener("pointerdown", onPointerDownOutside, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("pointerdown", onPointerDownOutside, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, updatePos]);

  return (
    <span
      ref={triggerRef}
      tabIndex={0}
      onMouseEnter={() => {
        if (!openedByTouchRef.current) setOpen(true);
      }}
      onMouseLeave={() => {
        if (!openedByTouchRef.current) setOpen(false);
      }}
      onFocus={() => setOpen(true)}
      onBlur={() => {
        setOpen(false);
        openedByTouchRef.current = false;
      }}
      onClick={(e) => {
        // Support gentle tap-to-toggle on mobile & desktop without triggering parent links/cards
        e.stopPropagation();
        openedByTouchRef.current = true;
        setOpen((v) => !v);
      }}
      className={`underline decoration-dotted underline-offset-[4px] decoration-zinc-500/70 hover:decoration-zinc-300 cursor-help transition-colors focus:outline-none ${className}`}
    >
      {children}

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            ref={tooltipRef}
            role="tooltip"
            style={{
              position: "fixed",
              left: pos.left,
              top: pos.top,
              visibility: pos.ready ? "visible" : "hidden",
              maxWidth: "min(264px, calc(100vw - 24px))",
              maxHeight: "calc(100dvh - 24px)",
            }}
            className="pointer-events-none z-[85] w-[264px] overflow-y-auto rounded-xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] px-3.5 py-2.5 text-left shadow-xl"
          >
            {title && (
              <span className="block text-[11px] font-medium text-[var(--text-primary)] mb-1">
                {title}
              </span>
            )}
            <span className="block text-[11px] leading-relaxed text-[var(--text-secondary)] font-normal">
              {definition}
            </span>
            {cue && (
              <span className="block text-[10.5px] leading-relaxed text-[var(--text-muted)] font-normal mt-1.5 pt-1.5 border-t border-[var(--border-subtle)]/75">
                {cue}
              </span>
            )}
          </span>,
          document.body
        )}
    </span>
  );
}

/**
 * Convenience wrapper backed by the Appendix dictionary so emotional-maturity terms
 * stay consistent, calm, and educational everywhere in the app.
 */
export function GlossaryTerm({
  id,
  children,
  className = "",
}: {
  id: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const concept = getConceptById(id);
  if (!concept) return <>{children ?? id}</>;
  return (
    <TermTooltip
      title={concept.term}
      definition={concept.summary}
      cue={concept.cue}
      className={className}
    >
      {children ?? concept.term}
    </TermTooltip>
  );
}
