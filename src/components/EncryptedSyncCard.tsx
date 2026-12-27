"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Lock,
  Smartphone,
  Upload,
} from "lucide-react";
import {
  collectSyncPayloadForCurrentRuntime,
  decryptSyncPayload,
  encryptSyncPayload,
  mergeSyncPayloadIntoCurrentRuntime,
  type SyncMergeCounts,
  type SyncPayload,
} from "@/lib/encryptedSync";
import { sfx } from "@/lib/sfx";

export function EncryptedSyncCard({ onMerged }: { onMerged?: () => void }) {
  const [exportPass, setExportPass] = useState("");
  const [showExportPass, setShowExportPass] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [fileRaw, setFileRaw] = useState<string | null>(null);
  const [importPass, setImportPass] = useState("");
  const [showImportPass, setShowImportPass] = useState(false);
  const [preview, setPreview] = useState<SyncPayload | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (exportBusy) return;
    setError(null);
    setNotice(null);
    setExportBusy(true);
    try {
      const payload = await collectSyncPayloadForCurrentRuntime();
      const encrypted = await encryptSyncPayload(payload, exportPass.trim());
      const dateStr = new Date().toISOString().slice(0, 10);
      const blob = new Blob([encrypted], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lovemyself-sync-${dateStr}.lovemyself`;
      a.click();
      URL.revokeObjectURL(url);
      setExportPass("");
      setNotice(
        "Created encrypted .lovemyself snapshot (AES-256-GCM). AirDrop or save it to merge on another device."
      );
      sfx.chime();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create encrypted file.");
    } finally {
      setExportBusy(false);
    }
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    setPreview(null);
    setFileName(file.name);
    setFileRaw(await file.text());
    sfx.tick(540);
  };

  const handleDecryptPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileRaw || importBusy) return;
    setError(null);
    setNotice(null);
    setImportBusy(true);
    try {
      const decrypted = await decryptSyncPayload(fileRaw, importPass.trim());
      setPreview(decrypted);
      sfx.tick(600);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not decrypt file.");
    } finally {
      setImportBusy(false);
    }
  };

  const formatMergeSummary = (added: SyncMergeCounts) => {
    const parts: string[] = [];
    if (added.checkIns) parts.push(`${added.checkIns} check-in(s)`);
    if (added.assessments) parts.push(`${added.assessments} weekly check-in(s)`);
    if (added.wins) parts.push(`${added.wins} small win(s)`);
    if (added.epiphanies) parts.push(`${added.epiphanies} epiphany(ies)`);
    if (added.patterns) parts.push(`${added.patterns} pattern(s)`);
    if (added.practiceSessions) parts.push(`${added.practiceSessions} practice rep(s)`);
    if (added.connections) parts.push(`${added.connections} connection(s)`);
    if (added.bookmarks) parts.push(`${added.bookmarks} bookmark(s)`);
    if (added.mindCanvasUpdated) parts.push("Mind Canvas");
    const couplesTotal =
      added.couplesPulses +
      added.couplesAssessments +
      added.couplesAppreciations +
      added.couplesLoops +
      added.couplesPassReveals +
      added.couplesPractice;
    if (couplesTotal) parts.push(`${couplesTotal} LoveOurselves item(s)`);
    return parts.length
      ? `Merged cleanly: +${parts.join(", ")}. All existing entries were preserved.`
      : "Everything in this file was already on this device - nothing duplicated.";
  };

  const handleConfirmMerge = async () => {
    if (!preview || importBusy) return;
    setError(null);
    setNotice(null);
    setImportBusy(true);
    try {
      const added = await mergeSyncPayloadIntoCurrentRuntime(preview);
      setNotice(formatMergeSummary(added));
      setPreview(null);
      setFileRaw(null);
      setFileName(null);
      setImportPass("");
      sfx.chime();
      onMerged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Merge failed.");
    } finally {
      setImportBusy(false);
    }
  };

  const previewCouplesCount = preview
    ? (preview.ourselves?.pulses?.length || 0) +
      (preview.ourselves?.assessments?.length || 0) +
      (preview.ourselves?.appreciations?.length || 0) +
      (preview.ourselves?.loops?.length || 0) +
      (preview.ourselves?.passReveals?.length || 0)
    : 0;

  return (
    <section className="mirror-card rounded-3xl p-6 space-y-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 shrink-0">
          <Smartphone className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h2 className="font-serif-soft text-lg text-zinc-100">
            Offline Encrypted File Backup
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed max-w-2xl">
            Prefer zero internet at all? Export a passphrase-locked{" "}
            <span className="font-mono text-zinc-300">.lovemyself</span> file encrypted locally
            with AES-256-GCM to AirDrop or save in iCloud Drive.
          </p>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Export side */}
        <form
          onSubmit={handleExport}
          className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-100">
            <Lock className="h-3.5 w-3.5 text-emerald-300" />
            1. Create encrypted snapshot
          </div>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Includes both LoveMyself and LoveOurselves notes. Choose a passphrase you&apos;ll enter
            on your other device.
          </p>
          <div className="relative">
            <input
              type={showExportPass ? "text" : "password"}
              value={exportPass}
              onChange={(e) => setExportPass(e.target.value)}
              placeholder="Passphrase (8+ characters)..."
              autoComplete="new-password"
              className="mirror-input w-full rounded-xl pl-3.5 pr-10 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <button
              type="button"
              onClick={() => setShowExportPass((v) => !v)}
              aria-label={showExportPass ? "Hide passphrase" : "Show passphrase"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
            >
              {showExportPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={exportPass.trim().length < 8 || exportBusy}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            {exportBusy ? "Encrypting..." : "Create .lovemyself file"}
          </button>
        </form>

        {/* Import / Merge side */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-100">
            <Upload className="h-3.5 w-3.5 text-amber-200" />
            2. Merge from another device
          </div>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Pick a <span className="font-mono text-zinc-400">.lovemyself</span> file (AirDropped or
            from iCloud Drive). Only new entries are added.
          </p>

          <label className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-3.5 py-1.5 text-xs text-zinc-200 cursor-pointer transition">
            <Upload className="h-3.5 w-3.5" />
            <span>{fileName || "Choose .lovemyself file"}</span>
            <input
              type="file"
              accept=".lovemyself,.json,application/json"
              onChange={handlePickFile}
              className="hidden"
            />
          </label>

          {fileRaw && !preview && (
            <form onSubmit={handleDecryptPreview} className="space-y-2.5 pt-1">
              <div className="relative">
                <input
                  type={showImportPass ? "text" : "password"}
                  value={importPass}
                  onChange={(e) => setImportPass(e.target.value)}
                  placeholder="Enter passphrase to unlock..."
                  autoComplete="current-password"
                  className="mirror-input w-full rounded-xl pl-3.5 pr-10 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => setShowImportPass((v) => !v)}
                  aria-label={showImportPass ? "Hide passphrase" : "Show passphrase"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                >
                  {showImportPass ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <button
                type="submit"
                disabled={!importPass.trim() || importBusy}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.06] hover:bg-white/[0.11] px-4 py-2 text-xs font-medium text-zinc-100 transition cursor-pointer disabled:opacity-45"
              >
                {importBusy ? "Decrypting..." : "Decrypt & preview"}
              </button>
            </form>
          )}

          {preview && (
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-3.5 space-y-2.5 text-xs">
              <div className="text-emerald-200 font-medium">
                Unlocked snapshot ({preview.exportedAt.slice(0, 10)})
              </div>
              <div className="text-zinc-300 leading-relaxed">
                {preview.myself.checkIns.length} pulse(s) · {preview.myself.assessments.length}{" "}
                weekly check-in(s) · {preview.myself.wins.length} small win(s) ·{" "}
                {preview.myself.epiphanies?.length || 0} epiphany(ies) ·{" "}
                {preview.myself.patterns.length} pattern(s) ·{" "}
                {preview.myself.connections?.length || 0} connection(s) ·{" "}
                {preview.myself.bookmarks?.length || 0} bookmark(s) · {previewCouplesCount}{" "}
                LoveOurselves item(s)
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleConfirmMerge}
                  disabled={importBusy}
                  className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-45"
                >
                  {importBusy ? "Merging..." : "Merge safely (keep existing)"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreview(null);
                    setImportPass("");
                  }}
                  className="rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
