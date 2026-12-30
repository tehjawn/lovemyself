"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { RotatingCalmText } from "@/components/RotatingCalmText";
import {
  Archive,
  Check,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  distillItemsHeuristically,
  type DistillClusterProposal,
  type DistillInputItem,
  type DistillKind,
  type DistillResponsePayload,
} from "@/lib/distillHeuristic";
import { handleActionModEnter, useSubmitShortcutLabel } from "@/lib/keyboardShortcuts";
import { TRANSITION_BACKDROP, TRANSITION_MODAL } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/runtime";

export interface DistillApplySelection {
  clusters: DistillClusterProposal[];
  mode: "archive" | "replace";
}

export function DistillModal({
  open,
  kind,
  items,
  quietIds,
  onClose,
  onApply,
}: {
  open: boolean;
  kind: DistillKind;
  items: DistillInputItem[];
  quietIds: Set<string>;
  onClose: () => void;
  onApply: (selection: DistillApplySelection) => Promise<void>;
}) {
  const webMode = isWebMode();
  const submitShortcut = useSubmitShortcutLabel();
  const [mounted, setMounted] = useState(false);

  const [scope, setScope] = useState<"all" | "quiet">("all");
  const [phase, setPhase] = useState<"choose" | "analyzing" | "review">("choose");
  const [engineLabel, setEngineLabel] = useState("");
  const [clusters, setClusters] = useState<DistillClusterProposal[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [applyMode, setApplyMode] = useState<"archive" | "replace">("archive");
  const [note, setNote] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setPhase("choose");
    setScope("all");
    setClusters([]);
    setSelectedIds(new Set());
    setApplyMode("archive");
    setNote(null);
    setApplying(false);
  }, [open]);

  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const scopedItems = useMemo(() => {
    if (scope === "quiet" && quietIds.size >= 2) {
      return items.filter((i) => quietIds.has(i.id));
    }
    return items;
  }, [items, scope, quietIds]);

  const runDistill = async () => {
    if (scopedItems.length < 2) return;
    setPhase("analyzing");
    setNote(null);
    sfx.tick(540);

    try {
      let result: DistillResponsePayload;
      if (webMode) {
        // Small intentional pause so transition feels calm rather than jarring
        await new Promise((r) => setTimeout(r, 420));
        result = distillItemsHeuristically(kind, scopedItems);
      } else {
        const res = await fetch("/api/distill", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind, items: scopedItems }),
        });
        if (!res.ok) {
          result = distillItemsHeuristically(kind, scopedItems);
        } else {
          result = (await res.json()) as DistillResponsePayload;
        }
      }

      setEngineLabel(
        result.engine.startsWith("ollama:")
          ? `Local AI (${result.engine.replace("ollama:", "")})`
          : "On-device grouping"
      );
      setClusters(result.clusters);
      setSelectedIds(new Set(result.clusters.map((c) => c.id)));
      setNote(result.note || null);
      setPhase("review");
      sfx.chime();
    } catch {
      const fallback = distillItemsHeuristically(kind, scopedItems);
      setEngineLabel("On-device grouping");
      setClusters(fallback.clusters);
      setSelectedIds(new Set(fallback.clusters.map((c) => c.id)));
      setNote(fallback.note || null);
      setPhase("review");
    }
  };

  const toggleCluster = (id: string) => {
    sfx.tick(500);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const updateClusterText = (id: string, proposedText: string) => {
    setClusters((prev) =>
      prev.map((c) => (c.id === id ? { ...c, proposedText } : c))
    );
  };

  const updateClusterSecondary = (id: string, proposedSecondary: string) => {
    setClusters((prev) =>
      prev.map((c) => (c.id === id ? { ...c, proposedSecondary } : c))
    );
  };

  const chosenClusters = clusters.filter(
    (c) => selectedIds.has(c.id) && c.proposedText.trim().length > 0
  );

  const handleConfirm = async () => {
    if (chosenClusters.length === 0 || applying) return;
    setApplying(true);
    try {
      await onApply({ clusters: chosenClusters, mode: applyMode });
      sfx.chime();
      onClose();
    } finally {
      setApplying(false);
    }
  };

  const nounPlural = kind === "epiphanies" ? "epiphanies" : "patterns";
  const nounSingular = kind === "epiphanies" ? "epiphany" : "pattern";

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center p-3 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={TRANSITION_BACKDROP}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={TRANSITION_MODAL}
            className="relative z-10 w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[86dvh] flex flex-col rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-5">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 shrink-0">
                  <Layers className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h2 className="font-serif-soft text-xl text-zinc-50 leading-snug">
                    Distill your {nounPlural}
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Gently weave overlapping {nounPlural} into a shorter, clearer list - you review every edit first.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close distill modal"
                className="rounded-xl p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {phase === "choose" && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <div className="text-xs text-zinc-400">Which items should we look at?</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setScope("all");
                          sfx.tick(500);
                        }}
                        className={`rounded-2xl border p-4 text-left transition cursor-pointer space-y-1 ${
                          scope === "all"
                            ? "border-emerald-400/45 bg-emerald-500/[0.08]"
                            : "border-[var(--border-subtle)] bg-white/[0.02] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <div className="text-sm font-medium text-zinc-100">
                          All active ({items.length})
                        </div>
                        <p className="text-xs text-zinc-400">
                          Look across your whole list for overlapping themes.
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={quietIds.size < 2}
                        onClick={() => {
                          setScope("quiet");
                          sfx.tick(500);
                        }}
                        className={`rounded-2xl border p-4 text-left transition cursor-pointer space-y-1 disabled:opacity-45 disabled:cursor-not-allowed ${
                          scope === "quiet"
                            ? "border-emerald-400/45 bg-emerald-500/[0.08]"
                            : "border-[var(--border-subtle)] bg-white/[0.02] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <div className="text-sm font-medium text-zinc-100">
                          Quiet lately ({quietIds.size})
                        </div>
                        <p className="text-xs text-zinc-400">
                          Only consolidate untended or older resting items.
                        </p>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] p-4 text-xs text-zinc-400 leading-relaxed space-y-1.5">
                    <div className="text-zinc-200 font-medium">Nothing is lost</div>
                    <p>
                      Your tending warmth carries forward automatically, and originals can be tucked softly into an archive drawer so you can always revisit or restore them.
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {webMode
                        ? "Runs 100% locally in your browser with zero cloud calls."
                        : "Runs privately on your Mac via local Ollama (with instant on-device fallback)."}
                    </p>
                  </div>
                </div>
              )}

              {phase === "analyzing" && (
                <div className="py-12 text-center space-y-4">
                  <div className="flex items-center justify-center gap-2">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        animate={{ opacity: [0.3, 1, 0.3], scale: [0.85, 1.12, 0.85] }}
                        transition={{ duration: 2.1, repeat: Infinity, ease: "easeInOut", delay: i * 0.28 }}
                        className="h-2.5 w-2.5 rounded-full bg-emerald-300"
                      />
                    ))}
                  </div>
                  <div className="space-y-1">
                    <div className="font-serif-soft text-lg text-zinc-100 min-h-[1.75rem]">
                      <RotatingCalmText
                        phrases={[
                          `Reading your ${scopedItems.length} ${nounPlural} gently...`,
                          "Noticing overlapping threads...",
                          "Keeping your voice intact...",
                          "Weaving a quieter list...",
                        ]}
                      />
                    </div>
                    <p className="text-xs text-zinc-500">
                      Looking for natural threads that belong together.
                    </p>
                  </div>
                </div>
              )}

              {phase === "review" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-300">
                      {clusters.length > 0
                        ? `Found ${clusters.length} natural group${clusters.length === 1 ? "" : "s"} to simplify`
                        : "Your list already feels crisp"}
                    </span>
                    {engineLabel && (
                      <span className="font-mono text-[11px] text-zinc-500">{engineLabel}</span>
                    )}
                  </div>

                  {note && (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 text-xs text-zinc-300">
                      {note}
                    </div>
                  )}

                  {clusters.map((cluster) => {
                    const checked = selectedIds.has(cluster.id);
                    return (
                      <div
                        key={cluster.id}
                        className={`rounded-2xl border p-4 space-y-3 transition ${
                          checked
                            ? "border-emerald-400/35 bg-emerald-500/[0.04]"
                            : "border-[var(--border-subtle)] bg-white/[0.015] opacity-60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => toggleCluster(cluster.id)}
                            className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer"
                          >
                            <span
                              className={`flex h-4 w-4 items-center justify-center rounded border transition ${
                                checked
                                  ? "border-emerald-400 bg-emerald-400 text-zinc-950"
                                  : "border-zinc-500"
                              }`}
                            >
                              {checked && <Check className="h-3 w-3" />}
                            </span>
                            <span className="font-medium">
                              Weave {cluster.sourceIds.length} {nounPlural} into 1 {nounSingular}
                            </span>
                          </button>

                          {cluster.combinedTendedCount > 0 && (
                            <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[10px] text-emerald-300">
                              Warmth preserved
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-zinc-400">{cluster.rationale}</p>

                        <textarea
                          rows={2}
                          value={cluster.proposedText}
                          onChange={(e) => updateClusterText(cluster.id, e.target.value)}
                          onKeyDown={(e) =>
                            handleActionModEnter(
                              e,
                              () => void handleConfirm(),
                              chosenClusters.length > 0 && !applying
                            )
                          }
                          disabled={!checked}
                          className="mirror-input w-full rounded-xl px-3.5 py-2.5 font-serif-soft text-base text-zinc-100 resize-none leading-snug"
                        />

                        {kind === "patterns" && (
                          <input
                            type="text"
                            value={cluster.proposedSecondary || ""}
                            onChange={(e) =>
                              updateClusterSecondary(cluster.id, e.target.value)
                            }
                            disabled={!checked}
                            placeholder="Optional calming reminder..."
                            className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-200 placeholder:text-zinc-500"
                          />
                        )}

                        <div className="space-y-1 pt-1">
                          <div className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                            Combines:
                          </div>
                          <ul className="space-y-1">
                            {cluster.sourceIds.map((sid) => {
                              const orig = itemMap.get(sid);
                              if (!orig) return null;
                              return (
                                <li
                                  key={sid}
                                  className="text-xs text-zinc-400 pl-2.5 border-l border-[var(--border-subtle)] leading-snug"
                                >
                                  {orig.text}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                    );
                  })}

                  {clusters.length > 0 && (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-zinc-400">With the original items:</span>
                      <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setApplyMode("archive");
                            sfx.tick(500);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition cursor-pointer ${
                            applyMode === "archive"
                              ? "bg-zinc-100 text-zinc-950 font-medium"
                              : "text-zinc-400 hover:text-zinc-100"
                          }`}
                        >
                          <Archive className="h-3 w-3" />
                          Tuck away
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setApplyMode("replace");
                            sfx.tick(500);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition cursor-pointer ${
                            applyMode === "replace"
                              ? "bg-zinc-100 text-zinc-950 font-medium"
                              : "text-zinc-400 hover:text-zinc-100"
                          }`}
                        >
                          <Trash2 className="h-3 w-3" />
                          Replace
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-6 py-4">
              {phase === "review" ? (
                <button
                  type="button"
                  onClick={() => setPhase("choose")}
                  className="text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  Cancel
                </button>
              )}

              {phase === "choose" && (
                <button
                  type="button"
                  disabled={scopedItems.length < 2}
                  onClick={() => void runDistill()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-45"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Find overlaps
                </button>
              )}

              {phase === "review" && clusters.length > 0 && (
                <button
                  type="button"
                  disabled={chosenClusters.length === 0 || applying}
                  onClick={() => void handleConfirm()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-45"
                >
                  {applying ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Distilling...
                    </>
                  ) : (
                    <>
                      Apply ({chosenClusters.length})
                      <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                        {submitShortcut}
                      </kbd>
                    </>
                  )}
                </button>
              )}

              {phase === "review" && clusters.length === 0 && (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer"
                >
                  Done
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
