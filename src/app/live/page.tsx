"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Check, Loader2, Shield, Sparkles } from "lucide-react";
import { LinguisticScoreCard } from "@/components/LinguisticScoreCard";
import { RotatingCalmText } from "@/components/RotatingCalmText";
import type { BodyTensionPoint, CheckInRecord, ProsodyMetrics } from "@/types/mirror";
import { sfx } from "@/lib/sfx";
import { isWebMode, webSaveCheckIn } from "@/lib/webStore";

const BiometricHud = dynamic(
  () => import("@/components/BiometricHud").then((m) => m.BiometricHud),
  {
    ssr: false,
    loading: () => <div className="h-80 rounded-3xl mirror-shimmer" />,
  }
);

export default function LiveMirrorStudioPage() {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [prosody, setProsody] = useState<ProsodyMetrics | null>(null);
  const [intention, setIntention] = useState("");
  const [anxietyScore, setAnxietyScore] = useState(5);
  const [saving, setSaving] = useState(false);
  const [savedCheckIn, setSavedCheckIn] = useState<CheckInRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveSessionAsCheckIn = async () => {
    if (!blob) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        entryDate: new Date().toISOString().slice(0, 10),
        anxietyScore,
        moodScore: Math.max(1, Math.min(10, Math.round((prosody?.calmnessIndex ?? 65) / 10))),
        tensionMap: [
          ...(prosody?.browTensionAvg && prosody.browTensionAvg >= 35
            ? [{ region: "head", intensity: prosody.browTensionAvg >= 60 ? 3 : 2 }]
            : []),
          ...(prosody?.jawBracingAvg && prosody.jawBracingAvg >= 35
            ? [{ region: "jaw", intensity: prosody.jawBracingAvg >= 60 ? 3 : 2 }]
            : []),
        ],
        triggerText: intention || "Live Mirror somatic reflection session",
        underlyingFear: "",
        restraintWin: "",
        journalText: "",
        contextTags: [],
        linkedMarkerIds: [18, 19],
        prosody,
        mediaType: "video",
        mediaDurationSec: prosody?.durationSec ?? null,
      };

      if (isWebMode()) {
        const saved = webSaveCheckIn({
          entryDate: payload.entryDate,
          anxietyScore: payload.anxietyScore,
          moodScore: payload.moodScore,
          tensionMap: payload.tensionMap as BodyTensionPoint[],
          triggerText: payload.triggerText,
          underlyingFear: payload.underlyingFear,
          restraintWin: payload.restraintWin,
          journalText: payload.journalText,
          contextTags: payload.contextTags,
          linkedMarkerIds: payload.linkedMarkerIds,
          prosody: payload.prosody,
          mediaType: null,
          mediaDurationSec: payload.mediaDurationSec,
        });
        sfx.chime();
        setSavedCheckIn(saved);
        return;
      }

      const fd = new FormData();
      fd.append("payload", JSON.stringify(payload));
      fd.append("media", blob, "live-mirror.webm");

      const res = await fetch("/api/check-ins", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save session");

      sfx.chime();
      setSavedCheckIn(data.checkIn);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-1 text-[11px] font-mono text-cyan-300 mb-2">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 mirror-breathe" />
            100% LOCAL WEBGPU / WASM · ZERO CLOUD FRAMES
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Live Mirror Studio
          </h1>
          <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
            Rehearse a difficult boundary, speak through a trigger, or simply watch your nervous
            system settle in real time. Record to run private, offline transcription and reflection
            on your Mac.
          </p>
        </div>
      </div>

      {/* The Full Biometric Face Mesh & Iris HUD */}
      <BiometricHud
        onCaptured={({ blob: b, prosody: p }) => {
          setBlob(b);
          setProsody(p);
          setSavedCheckIn(null);
        }}
      />

      {/* Save Recorded Session as Full Check-In */}
      {blob && !savedCheckIn && (
        <div className="mirror-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="text-sm font-semibold text-zinc-100">
              Analyze & Save This Video Reflection
            </div>
            <span className="text-[11px] text-zinc-400">
              Runs privately on your Mac
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs text-zinc-400">
                Session Context / Trigger (optional)
              </label>
              <input
                type="text"
                value={intention}
                onChange={(e) => setIntention(e.target.value)}
                placeholder="e.g. Practicing a calm boundary before calling my brother"
                className="w-full rounded-xl border border-white/10 bg-black/45 px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-cyan-400/50"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Anxiety Felt</span>
                <span className="font-mono text-zinc-100">{anxietyScore}/10</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={anxietyScore}
                onChange={(e) => {
                  setAnxietyScore(Number(e.target.value));
                  sfx.tick(360 + Number(e.target.value) * 32);
                }}
                className="mirror-slider w-full"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={saveSessionAsCheckIn}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 text-zinc-950 px-5 py-2.5 text-xs font-semibold hover:bg-emerald-300 transition cursor-pointer disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <RotatingCalmText
                  phrases={[
                    "Listening back to your voice...",
                    "Putting words to the moment...",
                    "Noticing tone and pace...",
                  ]}
                />
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Transcribe & Save to Vault
              </>
            )}
          </button>
        </div>
      )}

      {/* Post-Save Transcript + Ollama Score Card */}
      {savedCheckIn && (
        <div className="space-y-4">
          <div className="mirror-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <Check className="h-4 w-4" /> Session Transcribed & Saved Locally
              </span>
              <Link
                href="/"
                className="text-xs text-zinc-300 hover:text-white underline underline-offset-4"
              >
                View on Today Dashboard
              </Link>
            </div>
            {savedCheckIn.transcript && (
              <div className="rounded-xl bg-black/40 border border-white/[0.06] p-3.5 text-xs text-zinc-200 leading-relaxed">
                <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">
                  Offline Transcript ({savedCheckIn.transcriptSource})
                </div>
                &ldquo;{savedCheckIn.transcript}&rdquo;
              </div>
            )}
          </div>

          {savedCheckIn.analysis && (
            <LinguisticScoreCard analysis={savedCheckIn.analysis} />
          )}
        </div>
      )}

      {/* Grounded Scientific Framing Note */}
      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 flex items-start gap-3 text-xs text-zinc-400">
        <Shield className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
        <div>
          <span className="text-zinc-200 font-medium">Grounded Biometrics, Not Lie Detection: </span>
          All signals (brow furrow, jaw/lip bracing, blink rate, iris gaze drift, head posture, and
          vocal cadence) are measured purely as <em>correlative somatic indicators</em> to help you
          notice tension in your own nervous system before reacting.
        </div>
      </div>
    </div>
  );
}
