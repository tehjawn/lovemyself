"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { radialGlow } from "@/lib/glow";

const MIN_VISIBLE_MS = 0;
const FADE_OUT_MS = 150;

/**
 * Zero-dependency inline fallback script that stays completely dormant on normal fast loads
 * (< 3.5s) and gently reveals a calm mini Quiet Keys typing sanctuary + self-healing Reload
 * control if hydration stalls (slow connection, waking local Mac server, or stale SW chunk).
 */
const SPLASH_FALLBACK_SCRIPT = `(function(){
  if (typeof window === "undefined") return;
  if (window.__lmSplashBooted) return;
  window.__lmSplashBooted = true;
  var WORDS = [
    "grounded","soften","patience","stillness","repair","honesty",
    "breath","steady","curious","kindness","presence","warmth",
    "release","clarity","anchor","gentle","boundary","listening",
    "balance","compassion","unhurried","courage","trust","calm"
  ];
  var timer = window.setTimeout(function(){
    if (window.__lmHydrated) return;
    var root = document.getElementById("lm-splash-fallback");
    var wordEl = document.getElementById("lm-splash-word");
    var countEl = document.getElementById("lm-splash-count");
    var inputEl = document.getElementById("lm-splash-input");
    var reloadBtn = document.getElementById("lm-splash-reload");
    if (!root || !wordEl) return;

    root.style.opacity = "1";
    root.style.pointerEvents = "auto";
    root.removeAttribute("aria-hidden");

    var idx = Math.floor(Math.random() * WORDS.length);
    var pos = 0;
    var cleared = 0;
    var actx = null;

    function playTap(done) {
      try {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        if (!actx) actx = new Ctor();
        if (actx.state === "suspended") actx.resume().catch(function(){});
        var now = actx.currentTime;
        var osc = actx.createOscillator();
        var gain = actx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(done ? 528 : 190 + (pos % 5) * 14, now);
        osc.frequency.exponentialRampToValueAtTime(done ? 396 : 68, now + (done ? 0.24 : 0.045));
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(done ? 0.028 : 0.024, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + (done ? 0.28 : 0.055));
        osc.connect(gain);
        gain.connect(actx.destination);
        osc.start(now);
        osc.stop(now + (done ? 0.3 : 0.06));
      } catch (e) {}
    }

    function render() {
      var w = WORDS[idx];
      var typed = w.slice(0, pos);
      var curr = w.charAt(pos);
      var rest = w.slice(pos + 1);
      wordEl.innerHTML =
        '<span style="color:#f0eae0">' + typed + '</span>' +
        (curr ? '<span style="color:#d4cabd;box-shadow:inset 0 -2px 0 rgba(153,167,141,0.7)">' + curr + '</span>' : '') +
        '<span style="color:#6d655c">' + rest + '</span>';
      if (countEl) {
        countEl.textContent = cleared > 0 ? cleared + (cleared === 1 ? " word cleared" : " words cleared") : "Start typing to pass the moment";
      }
    }

    function handleChar(ch) {
      if (!ch || ch.length !== 1) return;
      var lower = ch.toLowerCase();
      if (!/^[a-z]$/.test(lower)) return;
      window.__lmSplashTyping = true;
      var w = WORDS[idx];
      if (lower === w.charAt(pos)) {
        pos += 1;
        if (pos >= w.length) {
          cleared += 1;
          playTap(true);
          idx = (idx + 1) % WORDS.length;
          pos = 0;
        } else {
          playTap(false);
        }
        render();
      }
    }

    render();

    window.__lmSplashKeyHandler = function(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key && e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleChar(e.key);
      }
    };
    window.addEventListener("keydown", window.__lmSplashKeyHandler, true);

    if (inputEl) {
      wordEl.addEventListener("click", function() {
        try { inputEl.focus(); } catch (e) {}
      });
      inputEl.addEventListener("input", function(e) {
        var val = (e.target && e.target.value) || "";
        if (e.target) e.target.value = "";
        for (var i = 0; i < val.length; i++) handleChar(val.charAt(i));
      });
    }

    if (reloadBtn) {
      reloadBtn.addEventListener("click", function() {
        reloadBtn.textContent = "Refreshing...";
        var done = function() { window.location.reload(); };
        if ("caches" in window) {
          caches.keys().then(function(keys) {
            return Promise.all(keys.map(function(k) { return caches.delete(k); }));
          }).finally(done);
        } else {
          done();
        }
      });
    }
  }, 3500);
  window.__lmSplashTimer = timer;
})();`;

declare global {
  interface Window {
    __lmHydrated?: boolean;
    __lmSplashTyping?: boolean;
    __lmSplashTimer?: number;
    __lmSplashKeyHandler?: (e: KeyboardEvent) => void;
  }
}

/**
 * SSR-rendered initial loading curtain that prevents first-paint hydration flickers.
 * Renders immediately from frame 0 with pure CSS animations, lifts away once hydrated,
 * and reveals a calm zero-dependency mini Quiet Keys typing game + self-healing Reload
 * button if loading stalls beyond 3.5 seconds.
 */
export function InitialLaunchSplash() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<"visible" | "exiting" | "done">("visible");
  const [readyWhileTyping, setReadyWhileTyping] = useState(false);

  const dismissSplash = () => {
    if (typeof window !== "undefined" && window.__lmSplashKeyHandler) {
      window.removeEventListener("keydown", window.__lmSplashKeyHandler, true);
      window.__lmSplashKeyHandler = undefined;
    }
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const exitMs = prefersReduced ? 180 : FADE_OUT_MS;
    setPhase("exiting");
    window.setTimeout(() => {
      setPhase("done");
    }, exitMs);
  };

  useEffect(() => {
    window.__lmHydrated = true;
    if (window.__lmSplashTimer) {
      clearTimeout(window.__lmSplashTimer);
      window.__lmSplashTimer = undefined;
    }

    // If the user already started typing on the fallback game while waiting,
    // offer a polite "App is ready" pill instead of yanking them away mid-word.
    if (window.__lmSplashTyping) {
      setReadyWhileTyping(true);
      return () => {
        if (window.__lmSplashKeyHandler) {
          window.removeEventListener("keydown", window.__lmSplashKeyHandler, true);
          window.__lmSplashKeyHandler = undefined;
        }
      };
    }

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const holdMs = MIN_VISIBLE_MS;
    const exitMs = prefersReduced ? 80 : FADE_OUT_MS;

    const exitTimer = setTimeout(() => {
      setPhase("exiting");
    }, holdMs);

    const doneTimer = setTimeout(() => {
      setPhase("done");
    }, holdMs + exitMs);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
      if (window.__lmSplashKeyHandler) {
        window.removeEventListener("keydown", window.__lmSplashKeyHandler, true);
        window.__lmSplashKeyHandler = undefined;
      }
    };
  }, []);

  if (phase === "done") return null;

  const isOurselves = pathname.startsWith("/us");
  const exiting = phase === "exiting";

  return (
    <div
      role="status"
      aria-label="Loading LoveMyself"
      aria-live="polite"
      data-launch-splash={phase}
      className={`fixed inset-0 z-[150] flex items-center justify-center bg-[var(--bg-obsidian)] transition-[opacity,transform] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting
          ? "opacity-0 scale-[1.025] pointer-events-none"
          : "opacity-100 scale-100"
      }`}
    >
      {/* Full-bleed closest-side radial atmospheric glow (zero inner box clipping) */}
      <div
        aria-hidden
        style={{
          background: isOurselves
            ? radialGlow("207,163,151", 0.20)
            : radialGlow("223,201,174", 0.17),
        }}
        className="pointer-events-none launch-halo absolute inset-0"
      />

      {/* Centered Emblem: calm core + energetic counter-rotating orbital arcs */}
      <div className="relative z-10 flex flex-col items-center gap-4 px-6 text-center">
        <div className="relative h-24 w-24 flex items-center justify-center">
          <svg
            viewBox="0 0 96 96"
            fill="none"
            className="h-24 w-24 overflow-visible"
            aria-hidden
          >
            {/* Whisper-quiet hairline guide ring */}
            <circle
              cx="48"
              cy="48"
              r="34"
              stroke="currentColor"
              strokeWidth="1"
              className="text-zinc-500/20"
            />

            {/* Outer kinetic arc + bright spark dot (warm oat sand, clockwise) */}
            <g className="launch-orbit-outer">
              <path
                d="M 48 14 A 34 34 0 0 1 80.3 37.5"
                stroke="#d9b88c"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeOpacity="0.92"
              />
              <path
                d="M 48 82 A 34 34 0 0 1 20.5 68"
                stroke="#d9b88c"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeOpacity="0.35"
              />
              <circle cx="80.3" cy="37.5" r="2.7" fill="#f0dec6" />
            </g>

            {/* Inner soothing counter-rotating arc + sage spark (eucalyptus, counter-clockwise) */}
            <g className="launch-orbit-inner">
              <path
                d="M 48 24 A 24 24 0 0 1 71.2 54.2"
                stroke="#9db394"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeOpacity="0.88"
              />
              <path
                d="M 48 72 A 24 24 0 0 1 24.8 41.8"
                stroke="#9db394"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeOpacity="0.32"
              />
              <circle cx="48" cy="24" r="2.3" fill="#c7dac0" />
            </g>

            {/* Gentle Stream Cut brand mark centered inside the breathing launch halo */}
            <g className="launch-core-dot">
              {isOurselves ? (
                <g transform="translate(24, 27.5) scale(0.63)">
                  <defs>
                    <clipPath id="splash-gsc-lt">
                      <path d="M 4 34 C 14 34 18 12.5 27.5 12.5 C 37 12.5 41 34 51 34 Z" />
                    </clipPath>
                    <clipPath id="splash-gsc-lb">
                      <path d="M 4 37 C 14 37 18 53 27.5 53 C 37 53 41 37 51 37 Z" />
                    </clipPath>
                    <mask id="splash-gsc-pm">
                      <rect x="0" y="0" width="76" height="64" fill="white" />
                      <path
                        d="M 2 42.6 Q 20 39.4 38 42.6 T 74 42.6"
                        stroke="black"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </mask>
                  </defs>
                  <path
                    d="M 4 34 C 14 34 18 12.5 27.5 12.5 C 37 12.5 41 34 51 34 Z"
                    fill="var(--brand-sand, #ddbb88)"
                    fillOpacity="0.92"
                  />
                  <path
                    d="M 25 34 C 35 34 39 12.5 48.5 12.5 C 58 12.5 62 34 72 34 Z"
                    fill="var(--brand-sage, #9db8a0)"
                    fillOpacity="0.92"
                  />
                  <path
                    clipPath="url(#splash-gsc-lt)"
                    d="M 25 34 C 35 34 39 12.5 48.5 12.5 C 58 12.5 62 34 72 34 Z"
                    fill="var(--brand-lens, #f3eadb)"
                  />
                  <g mask="url(#splash-gsc-pm)">
                    <path
                      d="M 4 37 C 14 37 18 53 27.5 53 C 37 53 41 37 51 37 Z"
                      fill="var(--brand-sand-mirror, #8a7252)"
                    />
                    <path
                      d="M 25 37 C 35 37 39 53 48.5 53 C 58 53 62 37 72 37 Z"
                      fill="var(--brand-sage-mirror, #586c5c)"
                    />
                    <path
                      clipPath="url(#splash-gsc-lb)"
                      d="M 25 37 C 35 37 39 53 48.5 53 C 58 53 62 37 72 37 Z"
                      fill="var(--brand-lens-mirror, #b2a899)"
                    />
                  </g>
                </g>
              ) : (
                <g transform="translate(27.5, 27.5) scale(0.64)">
                  <defs>
                    <mask id="splash-gsc-sm">
                      <rect x="0" y="0" width="64" height="64" fill="white" />
                      <path
                        d="M 5 42.6 Q 18.5 39.4 32 42.6 T 59 42.6"
                        stroke="black"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </mask>
                  </defs>
                  <path
                    d="M 7 34 C 18 34 22 12 32 12 C 42 12 46 34 57 34 Z"
                    fill="var(--brand-sage, #9db8a0)"
                  />
                  <path
                    d="M 7 37 C 18 37 22 53.5 32 53.5 C 42 53.5 46 37 57 37 Z"
                    fill="var(--brand-sage-mirror, #586c5c)"
                    mask="url(#splash-gsc-sm)"
                  />
                </g>
              )}
            </g>
          </svg>
        </div>

        <span className="font-serif-soft text-lg tracking-tight text-zinc-200/90">
          {isOurselves ? "LoveOurselves" : "LoveMyself"}
        </span>

        {/* Dormant offline mini Quiet Keys fallback (only fades in if loading takes > 3.5s) */}
        <div
          id="lm-splash-fallback"
          suppressHydrationWarning
          aria-hidden={!readyWhileTyping}
          style={
            readyWhileTyping
              ? { opacity: 1, pointerEvents: "auto" }
              : { opacity: 0, pointerEvents: "none" }
          }
          className="mt-4 flex flex-col items-center gap-3 transition-opacity duration-700"
        >
          <p className="text-xs text-zinc-500">
            {readyWhileTyping
              ? "Your space is ready whenever you finish."
              : "Taking a quiet moment to wake up..."}
          </p>

          <div
            id="lm-splash-word"
            suppressHydrationWarning
            className="font-serif-soft text-3xl sm:text-4xl tracking-[0.02em] py-1 cursor-text select-none"
          />

          <input
            id="lm-splash-input"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label="Type the calming word while loading"
            className="pointer-events-none absolute opacity-0 h-px w-px"
          />

          <div
            id="lm-splash-count"
            suppressHydrationWarning
            className="text-[11px] font-mono text-zinc-500"
          />

          <div className="flex items-center gap-3 pt-1">
            {readyWhileTyping ? (
              <button
                type="button"
                onClick={dismissSplash}
                className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer"
              >
                Enter {isOurselves ? "LoveOurselves" : "LoveMyself"} &rarr;
              </button>
            ) : (
              <button
                id="lm-splash-reload"
                type="button"
                className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3.5 py-1.5 text-xs text-zinc-300 transition cursor-pointer"
              >
                Reload
              </button>
            )}
          </div>
        </div>
      </div>

      <script
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: SPLASH_FALLBACK_SCRIPT }}
      />
    </div>
  );
}
