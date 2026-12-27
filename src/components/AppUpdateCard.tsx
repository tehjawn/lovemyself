"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  DownloadCloud,
  GitCommit,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/webStore";

interface UpdateCommitItem {
  hash: string;
  subject: string;
  relativeDate: string;
}

interface UpdateProgressStatus {
  phase:
    | "idle"
    | "starting"
    | "pulling"
    | "installing"
    | "building"
    | "rebuilding_mac_app"
    | "restarting"
    | "done"
    | "error";
  message: string;
  error: string | null;
  startedAt: string;
  updatedAt: string;
  fromCommit: string;
  toCommit: string;
  macosRebuilt?: boolean;
}

interface UpdateCheckResponse {
  supported: boolean;
  reason?: string;
  branch?: string;
  currentCommit?: string;
  currentSubject?: string;
  currentRelativeDate?: string;
  latestCommit?: string;
  behindCount?: number;
  hasUpdate?: boolean;
  commits?: UpdateCommitItem[];
  macosChanged?: boolean;
  dirty?: boolean;
  canUpdate?: boolean;
  fetchedRemote?: boolean;
  remoteError?: string | null;
  updateStatus?: UpdateProgressStatus | null;
}

const ACTIVE_PHASES = new Set([
  "starting",
  "pulling",
  "installing",
  "building",
  "rebuilding_mac_app",
  "restarting",
]);

const PHASE_STEPS: { id: string; label: string }[] = [
  { id: "pulling", label: "Pull" },
  { id: "building", label: "Build" },
  { id: "restarting", label: "Restart" },
];

function getNativeServerBridge(): { postMessage: (msg: { action: string }) => void } | null {
  if (typeof window === "undefined") return null;
  const wk = (
    window as unknown as {
      webkit?: {
        messageHandlers?: {
          lovemyselfServer?: { postMessage: (msg: { action: string }) => void };
        };
      };
    }
  ).webkit;
  return wk?.messageHandlers?.lovemyselfServer ?? null;
}

async function clearServiceWorkerCaches() {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const keys = await window.caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith("lovemyself-shell-"))
        .map((k) => window.caches.delete(k))
    );
  } catch {
    // ignore
  }
}

export function AppUpdateCard() {
  const webMode = isWebMode();
  const [info, setInfo] = useState<UpdateCheckResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [liveStatus, setLiveStatus] = useState<UpdateProgressStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showCommits, setShowCommits] = useState(false);
  const [reloading, setReloading] = useState(false);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startingCommitRef = useRef<string | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const triggerCleanReload = useCallback(async (macosRebuilt?: boolean) => {
    stopPolling();
    setReloading(true);
    sfx.chime();
    await clearServiceWorkerCaches();
    try {
      window.sessionStorage.removeItem("lovemyself_update_check_v1");
    } catch {
      // ignore
    }
    const bridge = getNativeServerBridge();
    if (macosRebuilt && bridge) {
      bridge.postMessage({ action: "relaunchApp" });
      setTimeout(() => window.location.reload(), 1600);
      return;
    }
    setTimeout(() => window.location.reload(), 650);
  }, [stopPolling]);

  const startPollingUpdate = useCallback(() => {
    stopPolling();
    let offlineTicks = 0;

    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch("/api/system/update?fetch=0", { cache: "no-store" });
        if (!res.ok) {
          offlineTicks++;
          if (offlineTicks >= 1) {
            setLiveStatus((prev) =>
              prev
                ? { ...prev, phase: "restarting", message: "Restarting your local server..." }
                : prev
            );
          }
          return;
        }
        offlineTicks = 0;
        const data = (await res.json()) as UpdateCheckResponse;
        setInfo(data);

        const st = data.updateStatus ?? null;
        if (st) setLiveStatus(st);

        // If server restarted onto a newer commit OR status explicitly reached done -> reload!
        const commitChanged =
          Boolean(startingCommitRef.current) &&
          Boolean(data.currentCommit) &&
          data.currentCommit !== startingCommitRef.current;

        if (st?.phase === "done" || commitChanged) {
          void triggerCleanReload(st?.macosRebuilt);
          return;
        }

        if (st?.phase === "error") {
          stopPolling();
          setUpdating(false);
          setActionError(st.error || st.message || "Update paused safely.");
        }
      } catch {
        // Expected briefly while server stops and restarts on port 3434
        offlineTicks++;
        setLiveStatus((prev) =>
          prev
            ? { ...prev, phase: "restarting", message: "Waiting for fresh server to reconnect..." }
            : prev
        );
      }
    }, 1400);
  }, [stopPolling, triggerCleanReload]);

  const checkForUpdates = useCallback(
    async (fetchRemote = true) => {
      if (webMode) return;
      setChecking(true);
      setActionError(null);
      try {
        const res = await fetch(`/api/system/update?fetch=${fetchRemote ? "1" : "0"}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as UpdateCheckResponse;
        setInfo(data);
        try {
          window.sessionStorage.setItem(
            "lovemyself_update_check_v1",
            JSON.stringify({
              checkedAt: Date.now(),
              behindCount: data.behindCount ?? 0,
              latestCommit: data.latestCommit ?? "",
            })
          );
          window.dispatchEvent(
            new CustomEvent("lovemyself:update-info", {
              detail: {
                behindCount: data.behindCount ?? 0,
                latestCommit: data.latestCommit ?? "",
              },
            })
          );
        } catch {
          // ignore
        }

        const st = data.updateStatus;
        if (
          st &&
          ACTIVE_PHASES.has(st.phase) &&
          Date.now() - new Date(st.updatedAt).getTime() < 10 * 60 * 1000
        ) {
          startingCommitRef.current = st.fromCommit;
          setLiveStatus(st);
          setUpdating(true);
          startPollingUpdate();
        }
      } finally {
        setChecking(false);
      }
    },
    [webMode, startPollingUpdate]
  );

  useEffect(() => {
    if (!webMode) {
      void checkForUpdates(true);
    }
    return stopPolling;
  }, [webMode, checkForUpdates, stopPolling]);

  const handleRestartToUpdate = async () => {
    if (updating || reloading) return;
    setActionError(null);
    setUpdating(true);
    startingCommitRef.current = info?.currentCommit ?? null;
    sfx.tick(580);

    try {
      const res = await fetch("/api/system/update", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUpdating(false);
        setActionError(data.error || "Could not start update.");
        return;
      }
      if (data.updateStatus) {
        setLiveStatus(data.updateStatus);
      }
      startPollingUpdate();
    } catch {
      setUpdating(false);
      setActionError("Could not reach the local server to start updating.");
    }
  };

  if (webMode) return null;

  const behindCount = info?.behindCount ?? 0;
  const hasUpdate = Boolean(info?.hasUpdate && behindCount > 0);
  const activePhase = liveStatus?.phase ?? "idle";

  const stepIndex =
    activePhase === "starting" || activePhase === "pulling" || activePhase === "installing"
      ? 0
      : activePhase === "building" || activePhase === "rebuilding_mac_app"
        ? 1
        : activePhase === "restarting" || activePhase === "done" || reloading
          ? 2
          : -1;

  return (
    <section
      id="updates"
      className="mirror-card rounded-3xl p-6 space-y-5 scroll-mt-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-2xl shrink-0 ${
              hasUpdate
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-white/[0.04] text-zinc-300"
            }`}
          >
            <DownloadCloud className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif-soft text-lg text-zinc-100">App Updates</h2>
              {info?.supported && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    updating || reloading
                      ? "bg-emerald-500/15 text-emerald-200"
                      : hasUpdate
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-white/[0.05] text-zinc-400"
                  }`}
                >
                  {reloading
                    ? "Reloading..."
                    : updating
                      ? "Updating..."
                      : hasUpdate
                        ? `${behindCount} new on GitHub`
                        : "Up to date"}
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              {info?.supported
                ? `Local build ${info.currentCommit || ""} (${info.branch || "main"}) · updated ${info.currentRelativeDate || "recently"}`
                : info?.reason || "Checks GitHub main for the latest local Mac improvements."}
            </p>
          </div>
        </div>

        {info?.supported && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={checking || updating || reloading}
              onClick={() => {
                sfx.tick(520);
                void checkForUpdates(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.06] cursor-pointer transition disabled:opacity-45"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
              {checking ? "Checking..." : "Check now"}
            </button>

            {hasUpdate && !updating && !reloading && (
              <button
                type="button"
                disabled={!info.canUpdate}
                onClick={() => void handleRestartToUpdate()}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart to update
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live Updating Progress Panel */}
      <AnimatePresence>
        {(updating || reloading) && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.07] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-emerald-100">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-300 shrink-0" />
                <span>
                  {reloading
                    ? "Update complete - refreshing your space..."
                    : liveStatus?.message || "Preparing update..."}
                </span>
              </div>
              <span className="font-mono text-[11px] text-emerald-300/85 shrink-0">
                {info?.currentCommit} → {info?.latestCommit}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {PHASE_STEPS.map((st, idx) => {
                const done = stepIndex > idx || reloading;
                const active = stepIndex === idx && !reloading;
                return (
                  <div
                    key={st.id}
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] border transition ${
                      done
                        ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
                        : active
                          ? "border-emerald-300/40 bg-white/[0.06] text-zinc-100"
                          : "border-white/[0.05] bg-white/[0.02] text-zinc-500"
                    }`}
                  >
                    {done ? (
                      <Check className="h-3 w-3 text-emerald-300 shrink-0" />
                    ) : active ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 mirror-breathe shrink-0" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-zinc-600 shrink-0" />
                    )}
                    <span>{st.label}</span>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-zinc-400">
              Builds quietly before swapping servers. Your drafts and local data stay safe.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Friendly Guardrails & Errors */}
      {info?.dirty && !updating && (
        <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] px-4 py-3 text-xs text-amber-100 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
          <span>
            Uncommitted local changes are present in this repo. Commit or stash them first so
            auto-update never overwrites your work.
          </span>
        </div>
      )}

      {info?.remoteError && !updating && (
        <div className="text-xs text-zinc-400">{info.remoteError}</div>
      )}

      {actionError && !updating && (
        <div className="rounded-2xl border border-rose-400/25 bg-rose-500/[0.08] px-4 py-3 text-xs text-rose-200 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Pending Commits Preview (Progressive Disclosure) */}
      {hasUpdate && !updating && !reloading && (info?.commits?.length ?? 0) > 0 && (
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setShowCommits((v) => !v);
                sfx.tick(480);
              }}
              className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
            >
              <span>
                {showCommits ? "Hide what's new" : `See what's new (${behindCount})`}
              </span>
              {showCommits ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            <span className="text-[11px] text-zinc-500">
              {info?.macosChanged
                ? "Includes native Mac app refresh · drafts stay safe"
                : "Builds quietly first · drafts & local data stay safe"}
            </span>
          </div>

          <AnimatePresence>
            {showCommits && (
              <motion.ul
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden space-y-1.5 pt-1"
              >
                {(info?.commits || []).map((c) => (
                  <li
                    key={c.hash}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GitCommit className="h-3.5 w-3.5 text-emerald-400/80 shrink-0" />
                      <span className="text-zinc-200 truncate">{c.subject}</span>
                    </div>
                    <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                      {c.hash} · {c.relativeDate}
                    </span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
