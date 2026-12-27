"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import { sfx } from "@/lib/sfx";
import {
  getBrowserStorageEstimate,
  getDeepArchiveStats,
  requestPersistentStorage,
  type BrowserStorageEstimate,
  type DeepArchiveStats,
} from "@/lib/storageArchive";
import {
  downloadFullBrowserBackup,
  formatBytes,
  getMonthlyRollups,
  getStoragePrefs,
  measureLocalStorage,
  previewCrunch,
  restoreDeepArchiveToLocal,
  runArchiveOlderHistory,
  runQuickTidy,
  runRollupAndTrim,
  saveStoragePrefs,
  subscribeStorageHealth,
  type CrunchHorizonMonths,
  type CrunchPreview,
  type LocalStorageSnapshot,
  type StorageHealthPrefs,
  type WarnThresholdPct,
} from "@/lib/storageHealth";
import { isWebMode } from "@/lib/webStore";

const THRESHOLD_OPTIONS: { value: WarnThresholdPct; label: string }[] = [
  { value: 70, label: "70%" },
  { value: 80, label: "80%" },
  { value: 90, label: "90%" },
];

const HORIZON_OPTIONS: { value: CrunchHorizonMonths; label: string }[] = [
  { value: 3, label: "3 mo" },
  { value: 6, label: "6 mo" },
  { value: 12, label: "12 mo" },
];

export function StorageHealthCard({
  dbBytes,
  mediaBytes,
  onSqliteOptimized,
}: {
  dbBytes?: number;
  mediaBytes?: number;
  onSqliteOptimized?: () => void;
}) {
  const webMode = isWebMode();

  const [prefs, setPrefs] = useState<StorageHealthPrefs>(() => getStoragePrefs());
  const [snap, setSnap] = useState<LocalStorageSnapshot>(() => measureLocalStorage());
  const [preview, setPreview] = useState<CrunchPreview>(() =>
    previewCrunch(getStoragePrefs().crunchHorizonMonths)
  );
  const [archiveStats, setArchiveStats] = useState<DeepArchiveStats | null>(null);
  const [browserEst, setBrowserEst] = useState<BrowserStorageEstimate | null>(null);
  const [rollupCount, setRollupCount] = useState(0);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmTrimOpen, setConfirmTrimOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshAll = useCallback(async (horizon?: CrunchHorizonMonths) => {
    const currentPrefs = getStoragePrefs();
    const h = horizon ?? currentPrefs.crunchHorizonMonths;
    setPrefs(currentPrefs);
    setSnap(measureLocalStorage());
    setPreview(previewCrunch(h));
    setRollupCount(getMonthlyRollups().length);
    const [aStats, bEst] = await Promise.all([
      getDeepArchiveStats(),
      getBrowserStorageEstimate(),
    ]);
    setArchiveStats(aStats);
    setBrowserEst(bEst);
  }, []);

  useEffect(() => {
    void refreshAll();
    return subscribeStorageHealth(() => {
      void refreshAll();
    });
  }, [refreshAll]);

  const showFeedback = (msg: string) => {
    setErrorMsg(null);
    setFeedback(msg);
  };

  const handleThresholdChange = (warnThresholdPct: WarnThresholdPct) => {
    saveStoragePrefs({ warnThresholdPct, snoozedUntilMs: 0 });
    setPrefs(getStoragePrefs());
    setSnap(measureLocalStorage());
    sfx.tick(520);
  };

  const handleHorizonChange = (crunchHorizonMonths: CrunchHorizonMonths) => {
    saveStoragePrefs({ crunchHorizonMonths });
    setPrefs(getStoragePrefs());
    setPreview(previewCrunch(crunchHorizonMonths));
    sfx.tick(520);
  };

  const handleToggleAutoTidy = () => {
    const next = !prefs.autoTidyOnQuota;
    saveStoragePrefs({ autoTidyOnQuota: next });
    setPrefs(getStoragePrefs());
    sfx.tick(next ? 560 : 460);
  };

  const handleRequestPersist = async () => {
    setBusyAction("persist");
    try {
      const granted = await requestPersistentStorage();
      await refreshAll();
      showFeedback(
        granted
          ? "Browser storage protection enabled - your browser will avoid clearing this data during cleanup."
          : "Your browser manages storage persistence automatically. Keeping a periodic backup file is always great practice."
      );
      sfx.tick(580);
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickTidy = async () => {
    setBusyAction("tidy");
    setErrorMsg(null);
    try {
      const res = runQuickTidy();
      await refreshAll();
      showFeedback(res.summary);
      sfx.chime();
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeepArchive = async () => {
    setBusyAction("archive");
    setErrorMsg(null);
    try {
      const res = await runArchiveOlderHistory(prefs.crunchHorizonMonths);
      await refreshAll();
      showFeedback(res.summary);
      sfx.chime();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not move entries to Deep Archive.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRollupTrim = async () => {
    setBusyAction("rollup");
    setErrorMsg(null);
    setConfirmTrimOpen(false);
    try {
      const res = await runRollupAndTrim(prefs.crunchHorizonMonths, {
        downloadBackupFirst: true,
      });
      await refreshAll();
      showFeedback(`${res.summary} A full backup file was downloaded first.`);
      sfx.chime();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not summarize older entries.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreArchive = async () => {
    setBusyAction("restore");
    setErrorMsg(null);
    try {
      const res = await restoreDeepArchiveToLocal();
      await refreshAll();
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        showFeedback(
          res.restoredCount > 0
            ? `Restored ${res.restoredCount} archived entries back to active browser storage.`
            : "Deep Archive is already empty."
        );
        sfx.tick(600);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadFullBackup = async () => {
    setBusyAction("backup");
    try {
      const filename = await downloadFullBrowserBackup();
      showFeedback(`Downloaded complete backup (${filename}).`);
      sfx.tick(600);
    } finally {
      setBusyAction(null);
    }
  };

  const handleVacuumSqlite = async () => {
    setBusyAction("vacuum");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sovereignty/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "vacuum" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not optimize database");
      showFeedback(data.message || "Local SQLite database compacted.");
      sfx.chime();
      onSqliteOptimized?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not optimize SQLite database.");
    } finally {
      setBusyAction(null);
    }
  };

  const levelTone =
    snap.level === "urgent"
      ? "text-rose-300 border-rose-400/30 bg-rose-500/12"
      : snap.level === "notice"
        ? "text-amber-200 border-amber-400/30 bg-amber-500/12"
        : "text-emerald-300 border-emerald-400/25 bg-emerald-500/10";

  const levelLabel =
    snap.level === "urgent"
      ? "Nearly full"
      : snap.level === "notice"
        ? "Worth tidying"
        : "Plenty of room";

  const nonEmptyBuckets = snap.buckets.filter((b) => b.bytes > 0);

  return (
    <section id="storage" className="mirror-card rounded-3xl p-6 space-y-6 scroll-mt-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/12 text-cyan-300 shrink-0">
            <HardDrive className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif-soft text-lg text-zinc-100">
              Storage &amp; Data Health
            </h2>
            <p className="text-xs text-zinc-400">
              {webMode
                ? "Monitor your 5 MB fast browser storage and archive or crunch older entries anytime."
                : "Keep your browser cache lean and compact your local SQLite database on demand."}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${levelTone}`}
        >
          {levelLabel} · {snap.pct}%
        </span>
      </div>

      {/* Live Segmented Storage Meter */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <span className="text-zinc-200 font-medium">
            Fast Browser Storage{" "}
            <span className="font-mono text-zinc-400 font-normal">
              ({formatBytes(snap.usedBytes)} / {formatBytes(snap.safeCapBytes)} safe cap)
            </span>
          </span>
          <span className="text-[11px] text-zinc-500">
            Alert at {prefs.warnThresholdPct}%
          </span>
        </div>

        <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06] flex">
          {nonEmptyBuckets.map((b) => {
            const widthPct = Math.max(0.6, (b.bytes / snap.safeCapBytes) * 100);
            return (
              <div
                key={b.id}
                style={{ width: `${Math.min(100, widthPct)}%` }}
                className={`${b.barClass} h-full transition-[width] duration-500`}
                title={`${b.label}: ${formatBytes(b.bytes)}`}
              />
            );
          })}
          {/* Gentle visual marker for alert threshold */}
          <div
            aria-hidden
            style={{ left: `${prefs.warnThresholdPct}%` }}
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-amber-300/60"
          />
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-0.5">
          {snap.buckets.map((b) => (
            <div key={b.id} className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
              <span className={`h-2 w-2 rounded-full ${b.dotClass}`} />
              <span>{b.label}</span>
              <span className="font-mono text-zinc-500">{formatBytes(b.bytes)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Deep Archive & Local SQLite Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <Archive className="h-3.5 w-3.5 text-emerald-300" />
              Compressed Deep Archive
            </span>
            {browserEst?.persisted ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" /> Protected
              </span>
            ) : (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleRequestPersist()}
                className="text-[11px] text-zinc-400 hover:text-zinc-100 underline underline-offset-2 cursor-pointer"
              >
                Protect storage
              </button>
            )}
          </div>
          {archiveStats && archiveStats.totalItems > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs text-zinc-400">
                {archiveStats.totalItems} archived entries stored in IndexedDB (
                <span className="font-mono text-zinc-200">
                  {formatBytes(archiveStats.compressedBytes)}
                </span>{" "}
                gzip, {archiveStats.compressionRatio}% smaller).
              </p>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleRestoreArchive()}
                className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 hover:text-emerald-200 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" /> Unpack back into fast storage
              </button>
            </div>
          ) : (
            <p className="text-xs text-zinc-500 leading-relaxed">
              IndexedDB holds hundreds of MB compressed on this device when you archive older months.
              {browserEst?.supported && browserEst.quotaBytes > 0
                ? ` (~${formatBytes(browserEst.quotaBytes)} browser capacity)`
                : ""}
            </p>
          )}
          {rollupCount > 0 && (
            <div className="text-[11px] text-zinc-500">
              {rollupCount} monthly trend rollup{rollupCount === 1 ? "" : "s"} preserved.
            </div>
          )}
        </div>

        {!webMode ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] p-4 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                <Database className="h-3.5 w-3.5 text-amber-300" />
                Local Mac SQLite
              </span>
              <p className="text-xs text-zinc-400">
                Database:{" "}
                <span className="font-mono text-zinc-200">
                  {formatBytes(dbBytes ?? 0)}
                </span>
                {typeof mediaBytes === "number" && mediaBytes > 0
                  ? ` · Media: ${formatBytes(mediaBytes)}`
                  : ""}
              </p>
            </div>
            <div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleVacuumSqlite()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.08] px-3.5 py-1.5 text-xs text-zinc-200 transition cursor-pointer disabled:opacity-50"
              >
                {busyAction === "vacuum" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                )}
                Compact SQLite (VACUUM)
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] p-4 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                <Download className="h-3.5 w-3.5 text-cyan-300" />
                Complete Backup
              </span>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Download everything in one file (active storage + Deep Archive + monthly rollups).
              </p>
            </div>
            <div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleDownloadFullBackup()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.08] px-3.5 py-1.5 text-xs text-zinc-200 transition cursor-pointer disabled:opacity-50"
              >
                {busyAction === "backup" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Download Full Backup
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Preferences Row: Warning Threshold, Horizon, Auto-Tidy */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-200">
              Warn me when browser storage reaches
            </div>
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1">
              {THRESHOLD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleThresholdChange(opt.value)}
                  className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                    prefs.warnThresholdPct === opt.value
                      ? "bg-zinc-100 text-zinc-950 font-medium"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-200">
              Archive or crunch entries older than
            </div>
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1">
              {HORIZON_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleHorizonChange(opt.value)}
                  className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                    prefs.crunchHorizonMonths === opt.value
                      ? "bg-zinc-100 text-zinc-950 font-medium"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)] cursor-pointer">
          <div>
            <div className="text-xs font-medium text-zinc-200">
              Auto-tidy temporary caches if storage fills up
            </div>
            <div className="text-[11px] text-zinc-500">
              Clears disposable API caches and expired drafts automatically so a save never stalls.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.autoTidyOnQuota}
            onClick={handleToggleAutoTidy}
            className={`relative h-6 w-10 rounded-full transition shrink-0 cursor-pointer ${
              prefs.autoTidyOnQuota ? "bg-emerald-500/75" : "bg-white/15"
            }`}
          >
            <span
              className={`block h-4 w-4 rounded-full bg-zinc-50 shadow transition-transform ${
                prefs.autoTidyOnQuota ? "translate-x-5" : "translate-x-1"
              }`}
            />
          </button>
        </label>
      </div>

      {/* On-Demand Crunch Options with Live Savings Preview */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-medium text-zinc-200 flex items-center gap-1.5">
            <Wand2 className="h-3.5 w-3.5 text-emerald-300" />
            Crunch data on demand
          </div>
          <span className="text-[11px] text-zinc-500">
            Cutoff: before {preview.cutoffDate}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Option 1: Quick Tidy */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-100">Quick Tidy</span>
                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] text-emerald-300">
                  Zero loss
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                {preview.quickTidyDetails}
              </p>
              <div className="font-mono text-[11px] text-zinc-300">
                Est. savings: ~{formatBytes(preview.quickTidyBytes)}
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleQuickTidy()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.05] hover:bg-white/[0.1] px-3 py-2 text-xs font-medium text-zinc-100 transition cursor-pointer disabled:opacity-50"
            >
              {busyAction === "tidy" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Run Quick Tidy
            </button>
          </div>

          {/* Option 2: Move Older to Deep Archive (IndexedDB + gzip) */}
          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.04] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-100">Deep Archive</span>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                  Recommended
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Moves entries older than {prefs.crunchHorizonMonths} mo to gzipped IndexedDB. Zero history lost.
              </p>
              <div className="font-mono text-[11px] text-zinc-300">
                {preview.archiveItemCount > 0
                  ? `${preview.archiveItemCount} entries · ~${formatBytes(preview.archiveBytes)}`
                  : `0 entries older than ${prefs.crunchHorizonMonths} mo`}
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction !== null || preview.archiveItemCount === 0}
              onClick={() => void handleDeepArchive()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {busyAction === "archive" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Archive Older Entries
            </button>
          </div>

          {/* Option 3: Backup & Summarize */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-100">Backup &amp; Summarize</span>
                <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] text-amber-200">
                  Max space
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Downloads a full JSON backup first, then condenses entries older than {prefs.crunchHorizonMonths} mo into monthly trends.
              </p>
              <div className="font-mono text-[11px] text-zinc-300">
                Est. savings: ~{formatBytes(preview.rollupBytes)}
              </div>
            </div>

            {!confirmTrimOpen ? (
              <button
                type="button"
                disabled={busyAction !== null || preview.rollupItemCount === 0}
                onClick={() => setConfirmTrimOpen(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/[0.08] hover:bg-amber-500/[0.15] px-3 py-2 text-xs font-medium text-amber-100 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Backup &amp; Crunch
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleRollupTrim()}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-full bg-amber-200 text-zinc-950 hover:bg-amber-100 px-2.5 py-2 text-xs font-medium transition cursor-pointer"
                >
                  {busyAction === "rollup" && <Loader2 className="h-3 w-3 animate-spin" />}
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmTrimOpen(false)}
                  className="rounded-full border border-[var(--border-subtle)] px-2.5 py-2 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}
    </section>
  );
}
