"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import {
  linkCloudSyncKey,
  previewCloudVault,
  type CloudVaultPreview,
} from "@/lib/cloudSync";
import { normalizeSyncKey } from "@/lib/cloudSyncCrypto";
import { EASE_PEACE } from "@/lib/motion";
import { updateOnboardingState } from "@/lib/onboarding";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";

export default function PairDevicePage() {
  const router = useRouter();
  const [detectedKey, setDetectedKey] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState("");
  const [checking, setChecking] = useState(false);
  const [linking, setLinking] = useState(false);
  const [preview, setPreview] = useState<CloudVaultPreview | null>(null);
  const [done, setDone] = useState<{ addedTotal: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inspectKey = async (raw: string) => {
    const normalized = normalizeSyncKey(raw);
    if (!normalized) {
      setError("That pairing link or Recovery Key looks incomplete. Please try scanning again.");
      return;
    }
    setDetectedKey(normalized);
    setChecking(true);
    setError(null);
    setPreview(null);
    try {
      const result = await previewCloudVault(normalized);
      setPreview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check your private sync vault.");
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawHash = window.location.hash.replace(/^#/, "").trim();
    if (!rawHash) return;

    // Immediately strip the key from the address bar so it never lingers in browser history
    try {
      window.history.replaceState(null, "", "/pair");
    } catch {
      // ignore
    }

    void inspectKey(decodeURIComponent(rawHash));
  }, []);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim() || checking) return;
    await inspectKey(manualInput);
  };

  const handleLinkNow = async () => {
    const keyToUse = preview?.syncKey || detectedKey;
    if (!keyToUse || linking) return;
    setLinking(true);
    setError(null);
    try {
      const res = await linkCloudSyncKey(keyToUse);
      if (res.ok) {
        updateOnboardingState({ introSeen: true });
        sfx.chime();
        setDone({ addedTotal: res.addedTotal });
        showCalmToast({
          message:
            res.addedTotal > 0
              ? `Device synced - brought over ${res.addedTotal} item(s) privately`
              : "This device is now synced",
          tone: "sage",
        });
        setTimeout(() => {
          router.push("/");
        }, 1200);
      } else {
        setError(res.error || "Could not finish syncing right now. Please try again.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not link this device.");
    } finally {
      setLinking(false);
    }
  };

  const summaryBits = (() => {
    if (!preview?.counts) return [];
    const c = preview.counts;
    const list: string[] = [];
    if (c.checkIns) list.push(`${c.checkIns} check-in${c.checkIns === 1 ? "" : "s"}`);
    if (c.assessments)
      list.push(`${c.assessments} deep reflection${c.assessments === 1 ? "" : "s"}`);
    if (c.wins) list.push(`${c.wins} small win${c.wins === 1 ? "" : "s"}`);
    if (c.epiphanies)
      list.push(`${c.epiphanies} epiphany${c.epiphanies === 1 ? "" : "ies"}`);
    if (c.patterns) list.push(`${c.patterns} pattern${c.patterns === 1 ? "" : "s"}`);
    if (c.connections)
      list.push(`${c.connections} connection${c.connections === 1 ? "" : "s"}`);
    if (c.bookmarks) list.push(`${c.bookmarks} bookmark${c.bookmarks === 1 ? "" : "s"}`);
    if (c.hasCanvas) list.push("Mind Canvas");
    return list;
  })();

  return (
    <div className="min-h-[calc(100dvh-6rem)] flex items-center justify-center py-6 px-1">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: EASE_PEACE }}
        className="w-full max-w-lg mirror-card rounded-3xl p-6 sm:p-8 space-y-6"
      >
        {/* Top Icon & Title */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 border border-emerald-400/20">
            {done ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <Smartphone className="h-6 w-6" />
            )}
          </div>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-emerald-300/85">
              <ShieldCheck className="h-3.5 w-3.5" />
              Zero-Knowledge Private Sync
            </div>
            <h1 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-snug">
              {done
                ? "You're all connected."
                : preview
                  ? "Connect this device?"
                  : "Pair with another device"}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-sm mx-auto">
              {done
                ? "Your phone and computer will now stay quietly in sync in the background."
                : "Everything stays encrypted on your devices - no account, no email, and nothing already here will be overwritten."}
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 text-center">
            {error}
          </div>
        )}

        {/* Loading Preview */}
        {checking && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-5 flex items-center justify-center gap-2.5 text-xs text-zinc-300">
            <RefreshCw className="h-4 w-4 animate-spin text-emerald-300" />
            Unlocking your encrypted vault preview locally...
          </div>
        )}

        {/* Done State */}
        {done && (
          <div className="space-y-4 text-center">
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] px-4 py-3.5 text-xs text-emerald-200">
              {done.addedTotal > 0
                ? `Safely merged ${done.addedTotal} item(s) onto this device.`
                : "Everything is synced and ready."}
            </div>
            <Link
              href="/"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-3 text-sm font-medium transition"
            >
              Open Summary
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {/* Preview Confirmed State (from QR scan or manual key check) */}
        {!done && !checking && preview && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-medium text-emerald-200">
                <Lock className="h-3.5 w-3.5" />
                {preview.exists
                  ? "Unlocked your private sync vault"
                  : "Ready to pair with your other device"}
              </div>
              {summaryBits.length > 0 ? (
                <p className="text-zinc-300 leading-relaxed">
                  {summaryBits.join(" · ")}
                </p>
              ) : (
                <p className="text-zinc-400 leading-relaxed">
                  Any entries you add on either device will stay gently mirrored from now on.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleLinkNow}
                disabled={linking}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-3 text-sm font-medium transition cursor-pointer disabled:opacity-50"
              >
                {linking ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Merging &amp; syncing...
                  </>
                ) : (
                  <>
                    Link &amp; Sync This Device
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <Link
                href="/"
                className="inline-flex w-full items-center justify-center rounded-full border border-[var(--border-subtle)] px-5 py-2.5 text-xs text-zinc-400 hover:text-zinc-100 transition"
              >
                Not now
              </Link>
            </div>
          </div>
        )}

        {/* Manual Recovery Key Entry (when visiting /pair without a QR hash) */}
        {!done && !checking && !preview && (
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="manual-recovery-key"
                className="flex items-center gap-1.5 text-xs text-zinc-300"
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-200" />
                Paste your LoveMyself or MyMori Recovery Key
              </label>
              <input
                id="manual-recovery-key"
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXXXX"
                autoComplete="off"
                spellCheck={false}
                className="mirror-input w-full rounded-2xl px-4 py-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500"
              />
            </div>

            <button
              type="submit"
              disabled={!manualInput.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-3 text-sm font-medium transition cursor-pointer disabled:opacity-45"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="text-center pt-1">
              <Link
                href="/vault#sync"
                className="text-xs text-zinc-500 hover:text-zinc-200 transition"
              >
                Go to Settings -&gt; Privacy &amp; Sync
              </Link>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
