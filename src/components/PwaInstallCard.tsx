"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  PlusSquare,
  Share,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import {
  dismissPwaBanner,
  getPwaInstallState,
  subscribePwaInstallState,
  triggerNativePwaInstall,
  type PwaInstallState,
} from "@/lib/pwaInstall";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";

/**
 * Settings -> General card for installing LoveMyself as a fullscreen Home Screen app (PWA).
 */
export function PwaInstallCard() {
  const [pwa, setPwa] = useState<PwaInstallState>(() => getPwaInstallState());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return subscribePwaInstallState(setPwa);
  }, []);

  const handleInstall = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const outcome = await triggerNativePwaInstall();
      if (outcome === "accepted") {
        sfx.chime();
        showCalmToast({
          message: "LoveMyself is being added to your Home Screen",
          tone: "sage",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      id="install-app"
      className="mirror-card rounded-3xl p-6 space-y-4 scroll-mt-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 shrink-0">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-serif-soft text-lg text-zinc-100">
              Install as an App
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed max-w-xl">
              Add LoveMyself to your Home Screen so it opens fullscreen without browser
              bars, works offline, and feels right at home on your phone.
            </p>
          </div>
        </div>

        {pwa.isStandalone && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            Installed as app
          </span>
        )}
      </div>

      {pwa.isStandalone ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-xs text-zinc-400 flex items-center gap-2.5">
          <Sparkles className="h-4 w-4 text-emerald-300 shrink-0" />
          <span>
            You&apos;re running LoveMyself in fullscreen app mode. Long-press the app icon
            on your Home Screen anytime for 1-tap Pulse or Take a Breath shortcuts.
          </span>
        </div>
      ) : pwa.canNativePrompt ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleInstall}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {busy ? "Opening installer..." : "Add to Home Screen"}
          </button>
          <span className="text-xs text-zinc-500">
            Installs instantly - no app store needed.
          </span>
        </div>
      ) : pwa.platform === "ios-safari" || pwa.platform === "ios-other" ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-2.5 text-xs">
          <div className="font-medium text-zinc-200">
            {pwa.platform === "ios-other"
              ? "Open this link in Safari to install on iPhone / iPad:"
              : "2 quick taps on iPhone or iPad:"}
          </div>
          <ol className="space-y-2 text-zinc-400">
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[11px] font-medium text-zinc-200">
                1
              </span>
              <span className="inline-flex items-center gap-1.5 flex-wrap">
                Tap the <Share className="h-3.5 w-3.5 text-zinc-200 inline" />{" "}
                <strong className="text-zinc-200 font-medium">Share</strong> button in
                Safari&apos;s bottom bar.
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[11px] font-medium text-zinc-200">
                2
              </span>
              <span className="inline-flex items-center gap-1.5 flex-wrap">
                Scroll down and tap{" "}
                <PlusSquare className="h-3.5 w-3.5 text-zinc-200 inline" />{" "}
                <strong className="text-zinc-200 font-medium">Add to Home Screen</strong>.
              </span>
            </li>
          </ol>
          <p className="text-[11px] text-zinc-500 pt-1">
            Tip: Adding to your Home Screen also keeps Safari from clearing your local journal
            after 7 days of inactivity.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-xs text-zinc-400 leading-relaxed space-y-1.5">
          <p>
            On Android Chrome, tap the <strong className="text-zinc-200 font-medium">⋮ menu</strong>{" "}
            and choose <strong className="text-zinc-200 font-medium">Add to Home screen -&gt; Install</strong>.
            On iPhone Safari, tap <strong className="text-zinc-200 font-medium">Share -&gt; Add to Home Screen</strong>.
          </p>
          <p className="text-[11px] text-zinc-500">
            Opened this link inside another app (or see &quot;Offline&quot; in the address bar)? Tap{" "}
            <strong className="text-zinc-300 font-medium">⋮ -&gt; Open in Chrome</strong> first so
            Chrome can install it.
          </p>
        </div>
      )}
    </section>
  );
}

/**
 * Whisper-quiet, dismissible install prompt tucked inside the mobile drawer
 * when browsing in a mobile browser (hidden automatically once installed).
 */
export function PwaDrawerBanner({ onDone }: { onDone?: () => void }) {
  const [pwa, setPwa] = useState<PwaInstallState>(() => getPwaInstallState());
  const [iosStepsOpen, setIosStepsOpen] = useState(false);

  useEffect(() => {
    return subscribePwaInstallState(setPwa);
  }, []);

  if (pwa.isStandalone || pwa.dismissedRecently) return null;
  const isMobilePlatform =
    pwa.platform === "ios-safari" ||
    pwa.platform === "ios-other" ||
    pwa.platform === "android";
  if (!isMobilePlatform && !pwa.canNativePrompt) return null;

  const handleAction = async () => {
    sfx.tick(540);
    if (pwa.canNativePrompt) {
      const outcome = await triggerNativePwaInstall();
      if (outcome === "accepted") {
        sfx.chime();
        onDone?.();
      }
      return;
    }
    setIosStepsOpen((v) => !v);
  };

  return (
    <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.06] px-3 py-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleAction}
          className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer group"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
            <Download className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-medium text-emerald-100 group-hover:text-white truncate">
              Install on Home Screen
            </span>
            <span className="block text-[10px] text-emerald-200/70 truncate">
              Fullscreen · works offline
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            sfx.tick(440);
            dismissPwaBanner();
          }}
          aria-label="Dismiss install hint"
          className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 transition cursor-pointer shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {iosStepsOpen && (
        <div className="text-[11px] text-zinc-300 leading-relaxed pt-1 border-t border-emerald-400/15 space-y-1">
          {pwa.platform === "android" ? (
            <p>
              Tap Chrome&apos;s <strong className="text-zinc-100">⋮ menu</strong> -&gt;{" "}
              <strong className="text-zinc-100">Add to Home screen -&gt; Install</strong>. If you
              opened this from another app, tap{" "}
              <strong className="text-zinc-100">⋮ -&gt; Open in Chrome</strong> first.
            </p>
          ) : (
            <p>
              In Safari, tap <Share className="h-3 w-3 inline mx-0.5 text-zinc-100" />{" "}
              <strong className="text-zinc-100">Share</strong> -&gt;{" "}
              <strong className="text-zinc-100">Add to Home Screen</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
