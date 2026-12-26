"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Home,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import {
  attemptChunkAutoRecovery,
  clearShellCachesAndReload,
  extractErrorMessage,
  isChunkSkewError,
} from "@/lib/chunkRecovery";

export function AppErrorFallback({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
}) {
  const [autoRecovering, setAutoRecovering] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);

  const isSkew = isChunkSkewError(error);
  const detailsText = [
    extractErrorMessage(error),
    error?.digest ? `Digest: ${error.digest}` : null,
    typeof window !== "undefined" ? `Route: ${window.location.pathname}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  useEffect(() => {
    if (attemptChunkAutoRecovery(error)) {
      setAutoRecovering(true);
    }
  }, [error]);

  const handleCleanRefresh = () => {
    setReloading(true);
    void clearShellCachesAndReload();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(detailsText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (autoRecovering) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 py-12 space-y-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/25 bg-emerald-500/10 text-emerald-300">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="font-serif-soft text-xl text-zinc-100">
            Syncing to the latest build...
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            A newer local build just loaded. Refreshing cleanly - your drafts stay safe.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
      <div className="mirror-card w-full max-w-md rounded-3xl p-6 sm:p-8 text-center space-y-6">
        <div className="space-y-2.5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.04] text-zinc-200">
            <RotateCcw className="h-5 w-5" />
          </div>
          <h1 className="font-serif-soft text-2xl text-zinc-50">
            {isSkew ? "A fresh build is ready" : "This view paused unexpectedly"}
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {isSkew
              ? "The local server updated while this page was open. One quick refresh loads the new version cleanly."
              : "Your entries and unsaved drafts are safely stored on your device. Try reloading this view below."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={reloading}
            onClick={handleCleanRefresh}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${reloading ? "animate-spin" : ""}`} />
            {reloading ? "Refreshing..." : "Refresh cleanly"}
          </button>

          {reset && !isSkew && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-4 py-2.5 text-xs text-zinc-200 transition cursor-pointer"
            >
              Try again
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              window.location.href = "/";
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-4 py-2.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            Summary
          </button>
        </div>

        {/* Quiet Collapsible Technical Details (no DevTools needed) */}
        <div className="border-t border-[var(--border-subtle)] pt-4 text-left">
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            className="mx-auto flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
          >
            <span>{showDetails ? "Hide details" : "Technical details"}</span>
            {showDetails ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>

          {showDetails && (
            <div className="mt-3 space-y-2">
              <pre className="rounded-2xl border border-[var(--border-subtle)] bg-black/30 p-3 font-mono text-[11px] text-zinc-400 whitespace-pre-wrap break-words max-h-36 overflow-y-auto">
                {detailsText || "Unknown client exception"}
              </pre>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy details
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
