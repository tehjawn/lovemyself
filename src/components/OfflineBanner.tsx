"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CloudOff,
  Copy,
  Keyboard,
  LifeBuoy,
  RefreshCw,
  Terminal,
  Wifi,
  X,
} from "lucide-react";

const QuietKeysGame = dynamic(
  () => import("./QuietKeysGame").then((m) => m.QuietKeysGame),
  { ssr: false }
);
import {
  flushOfflineQueue,
  getOfflineState,
  retryLocalServer,
  subscribeOfflineState,
  type OfflineSyncState,
} from "@/lib/offlineSync";
import { TRANSITION_BACKDROP, TRANSITION_MODAL } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/webStore";

interface NativeServerBridge {
  postMessage: (msg: { action: string }) => void;
}

function getNativeServerBridge(): NativeServerBridge | null {
  if (typeof window === "undefined") return null;
  const wk = (
    window as unknown as {
      webkit?: { messageHandlers?: { lovemyselfServer?: NativeServerBridge } };
    }
  ).webkit;
  return wk?.messageHandlers?.lovemyselfServer ?? null;
}

export function OfflineBanner({
  troubleshootOpen,
  onCloseTroubleshoot,
  onOpenTroubleshoot,
}: {
  troubleshootOpen: boolean;
  onCloseTroubleshoot: () => void;
  onOpenTroubleshoot: () => void;
}) {
  const [syncState, setSyncState] = useState<OfflineSyncState>(getOfflineState);
  const [mounted, setMounted] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [restartingNative, setRestartingNative] = useState(false);
  const [quietKeysOpen, setQuietKeysOpen] = useState(false);

  const webMode = isWebMode();

  useEffect(() => {
    setMounted(true);
    return subscribeOfflineState(setSyncState);
  }, []);

  useEffect(() => {
    if (!troubleshootOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseTroubleshoot();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [troubleshootOpen, onCloseTroubleshoot]);

  if (webMode) return null;

  const isOffline = syncState.status === "offline" || syncState.status === "checking";
  const showSyncedToast = syncState.status === "online" && syncState.lastSyncedCount > 0;
  const nativeBridge = mounted ? getNativeServerBridge() : null;

  const copyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(id);
      sfx.tick(600);
      setTimeout(() => setCopiedCmd((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      // ignore
    }
  };

  const handleNativeRestart = () => {
    if (!nativeBridge) return;
    setRestartingNative(true);
    sfx.tick(560);
    nativeBridge.postMessage({ action: "restart" });
    setTimeout(() => {
      void retryLocalServer().finally(() => setRestartingNative(false));
    }, 2200);
  };

  const handleRetry = async () => {
    sfx.tick(540);
    const ok = await retryLocalServer();
    if (ok) sfx.chime();
  };

  const startCmd = "pnpm start";
  const serviceCmd = "./scripts/install-local-service.sh";

  return (
    <>
      {/* 1. Calm Top Status Strip (Offline Mode OR Back Online Sync Confirmation) */}
      <AnimatePresence initial={false}>
        {isOffline && (
          <motion.div
            key="offline-strip"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden shrink-0 border-b border-amber-400/20 bg-amber-500/[0.08]"
          >
            <div className="mx-auto max-w-6xl px-4 sm:px-6 md:px-12 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2.5 min-w-0 text-amber-100">
                <button
                  type="button"
                  onClick={() => {
                    sfx.keyThock({ streakIndex: 2, onBeat: true });
                    setQuietKeysOpen(true);
                  }}
                  title="Play Quiet Keys while offline"
                  aria-label="Play Quiet Keys while offline"
                  className="rounded-full p-1 -ml-1 text-amber-300 hover:bg-amber-400/15 transition cursor-pointer shrink-0"
                >
                  <CloudOff className="h-4 w-4" />
                </button>
                <span className="leading-snug">
                  <span className="font-medium">Offline mode</span> - local server is paused.
                  <span className="hidden sm:inline text-amber-200/85">
                    {" "}
                    Drafts auto-save as you type, and completed entries sync when back.
                  </span>
                </span>
                {syncState.pendingCount > 0 && (
                  <span className="rounded-full bg-amber-400/20 border border-amber-400/35 px-2.5 py-0.5 text-[11px] text-amber-100 whitespace-nowrap shrink-0">
                    {syncState.pendingCount} waiting to sync
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    sfx.keyThock({ streakIndex: 2, onBeat: true });
                    setQuietKeysOpen(true);
                  }}
                  title="Quiet Keys - calm typing while waiting"
                  aria-label="Open Quiet Keys typing minigame"
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300/25 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1 text-xs text-amber-100/90 transition cursor-pointer"
                >
                  <Keyboard className="h-3 w-3" />
                  <span className="hidden md:inline">Quiet Keys</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRetry()}
                  disabled={syncState.status === "checking"}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1 text-xs font-medium text-amber-100 transition cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${syncState.status === "checking" ? "animate-spin" : ""}`}
                  />
                  {syncState.status === "checking" ? "Checking..." : "Retry"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(520);
                    onOpenTroubleshoot();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.05] hover:bg-white/[0.1] px-3 py-1 text-xs text-zinc-100 transition cursor-pointer"
                >
                  <LifeBuoy className="h-3 w-3" />
                  Troubleshoot
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {showSyncedToast && (
          <motion.div
            key="synced-strip"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden shrink-0 border-b border-emerald-400/20 bg-emerald-500/[0.09]"
          >
            <div className="mx-auto max-w-6xl px-4 sm:px-6 md:px-12 py-2 flex items-center justify-center gap-2 text-xs text-emerald-200">
              <Wifi className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                Back online · Synced {syncState.lastSyncedCount}{" "}
                {syncState.lastSyncedCount === 1 ? "change" : "changes"} to your Mac
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Calm Troubleshooting & Recovery Modal (Portaled above all UI) */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {troubleshootOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={TRANSITION_BACKDROP}
                onClick={onCloseTroubleshoot}
                className="fixed inset-0 z-[97] flex items-start justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto overscroll-contain"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Local Server and Offline Mode"
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={TRANSITION_MODAL}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl space-y-5 my-auto"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="font-serif-soft text-xl text-zinc-50">
                        Offline Mode &amp; Local Sync
                      </h2>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Everything you write stays saved safely on this device. While the
                        local companion service is paused, your app stays usable and syncs
                        automatically once it returns.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onCloseTroubleshoot}
                      aria-label="Close troubleshooting"
                      className="rounded-full p-2 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Live Diagnostics */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                      <div className="text-[11px] text-zinc-400">Local Server</div>
                      <div className="flex items-center gap-1.5 font-medium text-zinc-100">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            syncState.status === "online"
                              ? "bg-emerald-400"
                              : "bg-amber-400"
                          }`}
                        />
                        {syncState.status === "online"
                          ? "Connected"
                          : syncState.status === "checking"
                            ? "Checking..."
                            : "Paused"}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                      <div className="text-[11px] text-zinc-400">Offline Shell</div>
                      <div className="flex items-center gap-1.5 font-medium text-zinc-100">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            syncState.swRegistered ? "bg-emerald-400" : "bg-zinc-500"
                          }`}
                        />
                        {syncState.swRegistered ? "Cached" : "Active"}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                      <div className="text-[11px] text-zinc-400">Offline Queue</div>
                      <div className="font-medium text-zinc-100">
                        {syncState.pendingCount === 0
                          ? "All synced"
                          : `${syncState.pendingCount} pending`}
                      </div>
                    </div>
                  </div>

                  {/* What Works Offline vs Server-Dependent */}
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-2 text-xs">
                    <div className="flex items-start gap-2 text-zinc-200">
                      <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-medium text-zinc-100">Works offline now:</strong>{" "}
                        Auto-saved writing drafts across every page, plus Summary, Pulse, Small
                        Wins, Patterns, Epiphanies, Deep Reflection, Scenarios, 20 Markers &amp;
                        LoveOurselves (saved locally &amp; auto-synced).
                      </span>
                    </div>
                    <div className="flex items-start gap-2 text-zinc-400">
                      <CloudOff className="h-3.5 w-3.5 text-amber-300 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-medium text-zinc-300">Needs local desktop companion:</strong>{" "}
                        Private on-device AI Talk, voice narration, voice transcription &amp;
                        video/audio saves.
                      </span>
                    </div>
                  </div>

                  {/* Recovery Steps (plain button first; terminal commands tucked inside Advanced) */}
                  <div className="space-y-3">
                    {nativeBridge && (
                      <button
                        type="button"
                        onClick={handleNativeRestart}
                        disabled={restartingNative}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white py-2.5 px-5 text-xs font-medium transition cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${restartingNative ? "animate-spin" : ""}`}
                        />
                        {restartingNative
                          ? "Restarting local service..."
                          : "Restart Local Service"}
                      </button>
                    )}

                    <details className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5">
                      <summary className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer select-none">
                        <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Advanced: Desktop terminal commands</span>
                      </summary>
                      <div className="mt-3 space-y-3">
                        <div className="space-y-1.5">
                          <div className="text-[11px] text-zinc-400">
                            Start the local companion service:
                          </div>
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2">
                            <code className="text-xs text-emerald-300 truncate">{startCmd}</code>
                            <button
                              type="button"
                              onClick={() => void copyCommand("start", startCmd)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                            >
                              {copiedCmd === "start" ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-400" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> Copy
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-[11px] text-zinc-400">
                            Optional - keep it running automatically on desktop login:
                          </div>
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2">
                            <code className="text-xs text-zinc-300 truncate">{serviceCmd}</code>
                            <button
                              type="button"
                              onClick={() => void copyCommand("service", serviceCmd)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                            >
                              {copiedCmd === "service" ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-400" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> Copy
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </details>
                  </div>

                  {/* Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        sfx.keyThock({ streakIndex: 2, onBeat: true });
                        onCloseTroubleshoot();
                        setQuietKeysOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-3 py-1.5 text-[11px] text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
                    >
                      <Keyboard className="h-3 w-3 text-emerald-300/90" />
                      <span>Play Quiet Keys while waiting</span>
                    </button>
                    <div className="flex items-center gap-2">
                      {syncState.status === "online" && syncState.pendingCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void flushOfflineQueue()}
                          className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1.5 text-xs text-emerald-200 hover:bg-emerald-500/25 transition cursor-pointer"
                        >
                          Sync now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleRetry()}
                        disabled={syncState.status === "checking"}
                        className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            syncState.status === "checking" ? "animate-spin" : ""
                          }`}
                        />
                        Re-check
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {quietKeysOpen && (
        <QuietKeysGame
          open={quietKeysOpen}
          context="offline"
          onClose={() => setQuietKeysOpen(false)}
        />
      )}
    </>
  );
}
