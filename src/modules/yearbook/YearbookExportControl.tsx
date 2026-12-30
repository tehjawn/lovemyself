"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Printer,
  X,
} from "lucide-react";
import { EASE_PEACE, TRANSITION_POPOVER } from "@/lib/motion";
import { isWebMode } from "@/lib/runtime";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import { exportYearbookMarkdown } from "./storage";
import type { YearbookExportFormat } from "./exporters";
import type { YearbookEntry } from "./types";

interface FlightPayload {
  id: number;
  format: YearbookExportFormat;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

interface DownloadToastPayload {
  id: number;
  format: YearbookExportFormat;
  filename: string;
  blobUrl: string;
  sizeLabel: string;
}

const FORMAT_META: Record<
  YearbookExportFormat,
  {
    badge: string;
    title: string;
    subtitle: string;
    recommended?: boolean;
    pillClass: string;
    icon: typeof FileText;
  }
> = {
  pdf: {
    badge: "PDF",
    title: "Visual Keepsake",
    subtitle: "Editorial cover & chapter pages",
    recommended: true,
    pillClass: "border-amber-300/35 bg-amber-400/14 text-amber-200",
    icon: FileText,
  },
  docx: {
    badge: "DOCX",
    title: "Word / Docs",
    subtitle: "Word, Pages & Google Docs",
    pillClass: "border-cyan-300/30 bg-cyan-400/12 text-cyan-200",
    icon: FileSpreadsheet,
  },
  md: {
    badge: "MD",
    title: "Plain Text",
    subtitle: "Obsidian, Notion & Notes",
    pillClass: "border-emerald-400/30 bg-emerald-500/12 text-emerald-200",
    icon: FileCode2,
  },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function YearbookExportControl({
  entry,
  variant = "pill",
}: {
  entry: YearbookEntry;
  variant?: "pill" | "subtle";
}) {
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const [busyFormat, setBusyFormat] = useState<YearbookExportFormat | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [flight, setFlight] = useState<FlightPayload | null>(null);
  const [ripple, setRipple] = useState<{ id: number; x: number; y: number } | null>(null);
  const [toast, setToast] = useState<DownloadToastPayload | null>(null);
  const [openingDownloads, setOpeningDownloads] = useState(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastHoveredRef = useRef(false);
  const activeBlobUrlRef = useRef<string | null>(null);

  const webMode = isWebMode();

  const clearToastTimer = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearToastTimer();
    setToast(null);
  }, [clearToastTimer]);

  const scheduleToastAutoDismiss = useCallback(() => {
    clearToastTimer();
    toastTimerRef.current = setTimeout(() => {
      if (!toastHoveredRef.current) {
        setToast(null);
      }
    }, 11_000);
  }, [clearToastTimer]);

  useEffect(() => {
    return () => {
      clearToastTimer();
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
    };
  }, [clearToastTimer]);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const panelWidth = Math.min(308, window.innerWidth - 24);
    const margin = 12;
    const rawLeft = rect.right - panelWidth;
    const left = Math.max(margin, Math.min(window.innerWidth - panelWidth - margin, rawLeft));
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow < 310 && rect.top > 300) {
      setPos({ bottom: window.innerHeight - rect.top + 8, left });
    } else {
      setPos({ top: rect.bottom + 8, left });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const triggerDownload = useCallback(
    async (
      format: YearbookExportFormat,
      originEl?: HTMLElement | null
    ) => {
      if (busyFormat) return;
      setBusyFormat(format);
      sfx.tick(620);

      // Capture start coordinates BEFORE closing the popover
      const originRect = (originEl || buttonRef.current)?.getBoundingClientRect();
      const startX = originRect
        ? originRect.left + originRect.width * 0.5
        : window.innerWidth * 0.5;
      const startY = originRect
        ? originRect.top + originRect.height * 0.5
        : window.innerHeight * 0.4;
      const targetX = Math.max(24, window.innerWidth - (window.innerWidth >= 640 ? 46 : 34));
      const targetY = window.innerWidth >= 640 ? 28 : 24;

      setOpen(false);

      try {
        const { buildYearbookExport } = await import("./exporters");
        const { blob, filename } = buildYearbookExport(entry, format);

        if (activeBlobUrlRef.current) {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        }
        const blobUrl = URL.createObjectURL(blob);
        activeBlobUrlRef.current = blobUrl;

        // Trigger real browser file download
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();

        const nextToast: DownloadToastPayload = {
          id: Date.now(),
          format,
          filename,
          blobUrl,
          sizeLabel: formatFileSize(blob.size),
        };

        if (prefersReducedMotion) {
          sfx.chapterSettle();
          setToast(nextToast);
          scheduleToastAutoDismiss();
        } else {
          const flightId = Date.now();
          setFlight({
            id: flightId,
            format,
            startX,
            startY,
            targetX,
            targetY,
          });

          // Corner catch ripple + settling sound + toast right as file arrives
          setTimeout(() => {
            setFlight((curr) => (curr?.id === flightId ? null : curr));
            setRipple({ id: flightId, x: targetX, y: targetY });
            sfx.chapterSettle();
            setToast(nextToast);
            scheduleToastAutoDismiss();

            setTimeout(() => {
              setRipple((curr) => (curr?.id === flightId ? null : curr));
            }, 680);
          }, 560);
        }
      } catch {
        showCalmToast({
          message: "Could not build that export right now.",
          tone: "amber",
        });
      } finally {
        setBusyFormat(null);
      }
    },
    [busyFormat, entry, prefersReducedMotion, scheduleToastAutoDismiss]
  );

  const handleCopyText = useCallback(async () => {
    const md = exportYearbookMarkdown(entry);
    try {
      await navigator.clipboard.writeText(md);
      sfx.tick(580);
      setCopiedText(true);
      showCalmToast({
        message: `Copied ${entry.year} Yearbook text`,
        tone: "sage",
        durationMs: 2200,
      });
      setTimeout(() => {
        setCopiedText(false);
        setOpen(false);
      }, 650);
    } catch {
      showCalmToast({
        message: "Clipboard unavailable in this browser.",
        tone: "amber",
      });
    }
  }, [entry]);

  const handlePrint = useCallback(async () => {
    sfx.tick(540);
    setOpen(false);
    const { openYearbookPrintView } = await import("./exporters");
    openYearbookPrintView(entry);
  }, [entry]);

  const handleOpenDownloadsFolder = useCallback(async () => {
    if (!toast || openingDownloads) return;
    setOpeningDownloads(true);
    sfx.tick(540);
    try {
      const res = await fetch("/api/system/open-downloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: toast.filename }),
      });
      if (!res.ok) {
        showCalmToast({
          message: "Saved in your browser's Downloads folder.",
          tone: "sage",
        });
      }
    } catch {
      showCalmToast({
        message: "Saved in your browser's Downloads folder.",
        tone: "sage",
      });
    } finally {
      setOpeningDownloads(false);
    }
  }, [toast, openingDownloads]);

  const handlePreviewDownloaded = useCallback(() => {
    if (!toast) return;
    sfx.tick(540);
    if (toast.format === "pdf" || toast.format === "md") {
      window.open(toast.blobUrl, "_blank", "noopener,noreferrer");
    } else {
      // Re-trigger save for DOCX since browsers download rather than preview OOXML
      const a = document.createElement("a");
      a.href = toast.blobUrl;
      a.download = toast.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  }, [toast]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          sfx.tick(520);
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Export ${entry.year} Yearbook`}
        className={
          variant === "pill"
            ? "inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] hover:border-[var(--border-strong)] px-3.5 py-2.5 text-xs text-zinc-200 transition-colors cursor-pointer"
            : "inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer"
        }
      >
        <Download className="h-3.5 w-3.5" />
        <span>Export</span>
        <ChevronDown
          className={`h-3 w-3 opacity-70 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* ==================== MULTI-FORMAT EXPORT POPOVER ==================== */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={panelRef}
                role="menu"
                aria-label="Choose export format"
                initial={{
                  opacity: 0,
                  scale: 0.96,
                  y: pos.bottom !== undefined ? 6 : -6,
                }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.97,
                  y: pos.bottom !== undefined ? 4 : -4,
                }}
                transition={TRANSITION_POPOVER}
                style={{
                  position: "fixed",
                  left: pos.left,
                  top: pos.top,
                  bottom: pos.bottom,
                  width: Math.min(308, window.innerWidth - 24),
                }}
                className="z-[135] rounded-2xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] p-3 shadow-2xl space-y-2"
              >
                <div className="flex items-center justify-between px-1.5 pt-0.5 pb-1">
                  <span className="text-xs font-medium text-zinc-100">
                    Export {entry.year} Yearbook
                  </span>
                  <span className="text-[10px] text-zinc-500">100% offline</span>
                </div>

                <div className="space-y-1.5">
                  {(["pdf", "docx", "md"] as YearbookExportFormat[]).map((fmt) => {
                    const meta = FORMAT_META[fmt];
                    const Icon = meta.icon;
                    return (
                      <button
                        key={fmt}
                        role="menuitem"
                        type="button"
                        onClick={(e) => void triggerDownload(fmt, e.currentTarget)}
                        className="group w-full flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.07] hover:border-[var(--border-strong)] px-3 py-2.5 text-left transition-colors cursor-pointer"
                      >
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${meta.pillClass}`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-zinc-100 truncate">
                              {meta.title}
                            </span>
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-300 shrink-0">
                              .{fmt}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                            {meta.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => void handleCopyText()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    {copiedText ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 opacity-80" />
                        <span>Copy text</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePrint()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5 opacity-80" />
                    <span>Print view</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* ==================== FLYING KEEPSAKE FILE ARC ANIMATION ==================== */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {flight && (() => {
              const meta = FORMAT_META[flight.format];
              const Icon = meta.icon;
              const midX = flight.startX + (flight.targetX - flight.startX) * 0.56;
              const arcPeakY = Math.min(flight.startY, flight.targetY) - 44;

              return (
                <motion.div
                  key={flight.id}
                  aria-hidden
                  initial={{
                    x: flight.startX - 36,
                    y: flight.startY - 22,
                    scale: 0.92,
                    rotate: -7,
                    opacity: 0.95,
                  }}
                  animate={{
                    x: [flight.startX - 36, midX - 36, flight.targetX - 24],
                    y: [flight.startY - 22, arcPeakY, flight.targetY - 16],
                    scale: [0.92, 1.14, 0.54],
                    rotate: [-7, 5, -2],
                    opacity: [0.95, 1, 0.9, 0],
                  }}
                  transition={{
                    duration: 0.58,
                    times: [0, 0.45, 0.88, 1],
                    ease: EASE_PEACE,
                  }}
                  className="pointer-events-none fixed top-0 left-0 z-[165]"
                >
                  <div className="flex items-center gap-2 rounded-2xl border border-emerald-300/45 bg-[var(--bg-elevated)] px-3 py-2 shadow-[0_14px_34px_-6px_rgba(153,167,141,0.55)]">
                    <div
                      className={`flex h-6 w-6 items-center justify-center rounded-lg border ${meta.pillClass}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-zinc-100">
                      {meta.badge}
                    </span>
                  </div>
                </motion.div>
              );
            })()}

            {/* Corner Catch Ripple when file lands */}
            {ripple && (
              <motion.div
                key={`ripple-${ripple.id}`}
                aria-hidden
                style={{ left: ripple.x - 22, top: ripple.y - 22 }}
                initial={{ scale: 0.4, opacity: 0.9 }}
                animate={{ scale: 1.9, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.62, ease: "easeOut" }}
                className="pointer-events-none fixed z-[164] h-11 w-11 rounded-full border-2 border-emerald-300/75 bg-emerald-400/15"
              />
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* ==================== PROMINENT DOWNLOAD CONFIRMATION TOAST ==================== */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {toast && (() => {
              const meta = FORMAT_META[toast.format];
              const Icon = meta.icon;
              return (
                <motion.div
                  key={toast.id}
                  role="status"
                  aria-live="polite"
                  onPointerEnter={() => {
                    toastHoveredRef.current = true;
                  }}
                  onPointerLeave={() => {
                    toastHoveredRef.current = false;
                    scheduleToastAutoDismiss();
                  }}
                  initial={{ opacity: 0, y: -10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.97 }}
                  transition={{ duration: 0.26, ease: EASE_PEACE }}
                  className="fixed z-[160] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] inset-x-3 sm:inset-x-auto sm:bottom-auto sm:top-14 sm:right-4 sm:w-[372px] rounded-2xl border border-emerald-400/35 bg-[var(--bg-elevated)]/98 backdrop-blur-xl p-3.5 shadow-[0_20px_50px_-14px_rgba(0,0,0,0.6)] space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${meta.pillClass}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                        <span className="text-xs font-medium text-zinc-50">
                          Saved to Downloads
                        </span>
                        <span className="text-[11px] text-zinc-500 tabular-nums">
                          · {toast.sizeLabel}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-zinc-300 break-all mt-0.5">
                        {toast.filename}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        {webMode
                          ? "Check your browser's Downloads tray or open below."
                          : "Ready in your Mac's Downloads folder."}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={dismissToast}
                      aria-label="Dismiss download notice"
                      className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {!webMode ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleOpenDownloadsFolder()}
                          disabled={openingDownloads}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>Open Downloads</span>
                        </button>
                        {(toast.format === "pdf" || toast.format === "md") && (
                          <button
                            type="button"
                            onClick={handlePreviewDownloaded}
                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-3.5 py-1.5 text-xs text-zinc-200 transition-colors cursor-pointer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Preview</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handlePreviewDownloaded}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>
                            {toast.format === "docx" ? "Save again" : "Open / Preview"}
                          </span>
                        </button>
                        {toast.format !== "docx" && (
                          <button
                            type="button"
                            onClick={() => {
                              const a = document.createElement("a");
                              a.href = toast.blobUrl;
                              a.download = toast.filename;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                            }}
                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-3 py-1.5 text-xs text-zinc-200 transition-colors cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Again</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </motion.div>
              );
            })()}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
