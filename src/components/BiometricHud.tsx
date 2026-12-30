"use client";

import React, { useEffect, useRef, useState } from "react";
import { radialGlow } from "@/lib/glow";
import {
  Activity,
  Camera,
  CameraOff,
  Circle,
  Eye,
  EyeOff,
  Loader2,
  Square,
  Trash2,
} from "lucide-react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import {
  FaceTelemetrySession,
  drawFaceMeshOverlay,
  drawMiniWireframeMesh,
  getLocalFaceLandmarker,
  type FaceFrameTelemetry,
} from "@/lib/vision/faceTelemetry";
import { LocalProsodyTracker } from "@/lib/prosody/analyzer";
import type { ProsodyMetrics } from "@/types/mirror";
import { audioSanctuary } from "@/lib/audioController";
import { sfx } from "@/lib/sfx";

interface Props {
  /** Compact mode when embedded inside Check-In */
  compact?: boolean;
  /** Default telemetry drawer state (false = serene Zen Mirror default) */
  defaultTelemetryOpen?: boolean;
  /** Called whenever a recording finishes (or is cleared) */
  onCaptured?: (result: {
    blob: Blob | null;
    mediaType: "video" | null;
    prosody: ProsodyMetrics | null;
  }) => void;
  /** Quietly syncs live somatic readings into Check-In state */
  onSyncSomatic?: (snapshot: {
    calmness: number;
    browTension: number;
    jawBracing: number;
    gazeStability: number;
    blinkRatePerMin: number;
  }) => void;
}

interface SparkHistory {
  brow: number[];
  jaw: number[];
  blink: number[];
  vocal: number[];
}

function MiniSparkline({
  values,
  stroke,
}: {
  values: number[];
  stroke: string;
}) {
  const pts = values.length > 1 ? values : [10, 10];
  const d = pts
    .map((v, i) => {
      const x = (i / Math.max(1, pts.length - 1)) * 78;
      const y = 20 - (Math.min(100, Math.max(0, v)) / 100) * 18;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox="0 0 80 22" className="h-5 w-20 shrink-0 overflow-visible">
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BiometricHud({
  compact = false,
  defaultTelemetryOpen = false,
  onCaptured,
  onSyncSomatic,
}: Props) {
  const [cameraActive, setCameraActive] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const [showOverlay, setShowOverlay] = useState(true);
  const [showTelemetry, setShowTelemetry] = useState(defaultTelemetryOpen);
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [capturedMetrics, setCapturedMetrics] = useState<ProsodyMetrics | null>(null);
  const [autoSyncedOnce, setAutoSyncedOnce] = useState(false);

  const [telemetry, setTelemetry] = useState<FaceFrameTelemetry>({
    detected: false,
    landmarks: [],
    pose: { pitch: 0, yaw: 0, roll: 0 },
    iris: { leftX: 0, leftY: 0, rightX: 0, rightY: 0, gazeX: 0, gazeY: 0 },
    signals: {
      browTension: 0,
      jawBracing: 0,
      eyeStrain: 0,
      blinkRatePerMin: 0,
      gazeStability: 0,
      facialTension: 0,
      calmness: 0,
    },
  });

  const [audioLive, setAudioLive] = useState({
    level: 0,
    pitchHz: 0,
    speechRateWpm: 0,
    stressCorrelate: 0,
  });

  const [gazePath, setGazePath] = useState<{ x: number; y: number }[]>([]);
  const [sparks, setSparks] = useState<SparkHistory>({
    brow: Array(24).fill(8),
    jaw: Array(24).fill(6),
    blink: Array(24).fill(14),
    vocal: Array(24).fill(12),
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const faceSessionRef = useRef<FaceTelemetrySession>(new FaceTelemetrySession());
  const prosodyRef = useRef<LocalProsodyTracker | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const frameCounterRef = useRef<number>(0);
  const showOverlayRef = useRef<boolean>(true);
  const audioLiveRef = useRef(audioLive);
  const syncedRef = useRef<boolean>(false);
  const onSyncRef = useRef(onSyncSomatic);

  useEffect(() => {
    showOverlayRef.current = showOverlay;
  }, [showOverlay]);

  useEffect(() => {
    audioLiveRef.current = audioLive;
  }, [audioLive]);

  useEffect(() => {
    onSyncRef.current = onSyncSomatic;
  }, [onSyncSomatic]);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (prosodyRef.current) {
      prosodyRef.current.stop();
      prosodyRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setRecording(false);
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCamera = async () => {
    setError(null);
    setLoadingModel(true);
    syncedRef.current = false;
    setAutoSyncedOnce(false);
    try {
      const [landmarker, stream] = await Promise.all([
        getLocalFaceLandmarker(),
        navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: "user" },
          audio: true,
        }),
      ]);

      landmarkerRef.current = landmarker;
      streamRef.current = stream;
      faceSessionRef.current.reset();

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      prosodyRef.current = new LocalProsodyTracker();
      prosodyRef.current.start(stream, {
        onLiveUpdate: (live) => setAudioLive(live),
      });

      setCameraActive(true);
      setLoadingModel(false);
      sfx.tick(580);

      let stableFrames = 0;

      const renderLoop = () => {
        const video = videoRef.current;
        const lm = landmarkerRef.current;
        if (video && lm && video.readyState >= 2) {
          if (video.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = video.currentTime;
            const nowMs = performance.now();
            const res = lm.detectForVideo(video, nowMs);
            const frame = faceSessionRef.current.process(res, nowMs);

            const overlay = overlayCanvasRef.current;
            if (overlay) {
              if (
                overlay.width !== video.videoWidth ||
                overlay.height !== video.videoHeight
              ) {
                overlay.width = video.videoWidth || 640;
                overlay.height = video.videoHeight || 480;
              }
              const ctx = overlay.getContext("2d");
              if (ctx) {
                if (showOverlayRef.current && frame.detected) {
                  drawFaceMeshOverlay(
                    ctx,
                    frame.landmarks,
                    overlay.width,
                    overlay.height,
                    frame.signals.facialTension
                  );
                } else {
                  ctx.clearRect(0, 0, overlay.width, overlay.height);
                }
              }
            }

            const mini = miniCanvasRef.current;
            if (mini) {
              const mctx = mini.getContext("2d");
              if (mctx) {
                drawMiniWireframeMesh(mctx, frame.landmarks, mini.width, mini.height);
              }
            }

            // Quietly auto-sync once after ~2s of steady face lock
            if (frame.detected) {
              stableFrames++;
              if (!syncedRef.current && stableFrames === 45 && onSyncRef.current) {
                syncedRef.current = true;
                setAutoSyncedOnce(true);
                onSyncRef.current({
                  calmness: frame.signals.calmness,
                  browTension: frame.signals.browTension,
                  jawBracing: frame.signals.jawBracing,
                  gazeStability: frame.signals.gazeStability,
                  blinkRatePerMin: frame.signals.blinkRatePerMin,
                });
              }
            }

            frameCounterRef.current++;
            if (frameCounterRef.current % 3 === 0) {
              setTelemetry(frame);
              setGazePath([...faceSessionRef.current.getGazePath()]);
              setSparks((prev) => ({
                brow: [...prev.brow.slice(1), frame.signals.browTension],
                jaw: [...prev.jaw.slice(1), frame.signals.jawBracing],
                blink: [
                  ...prev.blink.slice(1),
                  Math.min(100, frame.signals.blinkRatePerMin * 3.5),
                ],
                vocal: [...prev.vocal.slice(1), audioLiveRef.current.stressCorrelate],
              }));
            }
          }
        }
        rafRef.current = requestAnimationFrame(renderLoop);
      };

      rafRef.current = requestAnimationFrame(renderLoop);
    } catch (err) {
      setLoadingModel(false);
      setError(
        err instanceof Error
          ? err.message
          : "Camera or microphone access denied. Enable permissions in macOS System Settings."
      );
    }
  };

  const startRecording = () => {
    if (!streamRef.current) return;
    setError(null);
    faceSessionRef.current.reset();

    if (prosodyRef.current) prosodyRef.current.stop();
    prosodyRef.current = new LocalProsodyTracker();
    prosodyRef.current.start(streamRef.current, {
      onLiveUpdate: (live) => setAudioLive(live),
    });

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : "video/webm";

    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    chunksRef.current = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);

      const audioMetrics = prosodyRef.current
        ? prosodyRef.current.stop()
        : {
            speechRateWpm: 0,
            pauseRatio: 0.25,
            longPauseCount: 0,
            pitchMeanHz: 0,
            pitchVarianceHz: 0,
            energyVariance: 0,
            stressCorrelateScore: 30,
            durationSec: Math.max(1, elapsedSec),
          };

      if (streamRef.current) {
        prosodyRef.current = new LocalProsodyTracker();
        prosodyRef.current.start(streamRef.current, {
          onLiveUpdate: (live) => setAudioLive(live),
        });
      }

      const faceSummary = faceSessionRef.current.getSummary();
      const combinedStress = Math.round(
        audioMetrics.stressCorrelateScore * 0.55 +
          (faceSummary.facialTensionIndex ?? audioMetrics.stressCorrelateScore) * 0.45
      );

      const merged: ProsodyMetrics = {
        ...audioMetrics,
        ...faceSummary,
        stressCorrelateScore: Math.min(98, Math.max(8, combinedStress)),
      };

      setCapturedMetrics(merged);
      onCaptured?.({ blob, mediaType: "video", prosody: merged });
      sfx.chime();
    };

    mediaRecorderRef.current = recorder;
    recorder.start(250);
    setElapsedSec(0);
    setRecording(true);
    audioSanctuary.setRecordingActive(true);
    sfx.tick(640);

    timerRef.current = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
    audioSanctuary.setRecordingActive(false);
    sfx.tick(440);
  };

  const clearCaptured = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setCapturedMetrics(null);
    onCaptured?.({ blob: null, mediaType: null, prosody: null });
    sfx.tick(340);
  };

  const formatTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const calmPct = telemetry.detected ? telemetry.signals.calmness : 0;
  const gazeLabel =
    telemetry.signals.gazeStability >= 80
      ? "Steady gaze"
      : telemetry.signals.gazeStability >= 55
        ? "Shifting gaze"
        : "Restless gaze";

  return (
    <div className="space-y-4">
      {/* Warm Sanctuary Mirror Viewport */}
      <div className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div
          className={`relative w-full ${
            compact ? "min-h-[250px] sm:min-h-[310px]" : "min-h-[320px] sm:min-h-[420px]"
          } flex items-center justify-center transition-colors duration-300 ${
            cameraActive ? "bg-[#141210]" : "bg-[var(--bg-surface)]"
          }`}
        >
          <video
            ref={videoRef}
            muted
            playsInline
            className={`h-full w-full object-cover scale-x-[-1] ${
              cameraActive ? "block" : "hidden"
            }`}
          />
          <canvas
            ref={overlayCanvasRef}
            className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
              cameraActive ? "block" : "hidden"
            }`}
          />

          {/* Warm Calm Standby State */}
          {!cameraActive && (
            <div className="relative p-9 sm:p-11 text-center space-y-4 max-w-md">
              <div
                aria-hidden
                style={{ background: radialGlow("212,189,160", 0.16) }}
                className="pointer-events-none absolute inset-0 m-auto h-52 w-52 rounded-full"
              />
              <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.03] text-zinc-200">
                <Camera className="h-5 w-5" />
              </div>
              <div className="relative space-y-1.5">
                <div className="font-serif-soft text-lg text-zinc-100">
                  Talk it through gently
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Speak out loud at your own pace. Your video, voice, and subtle calm cues stay
                  completely private on your device.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingModel}
                onClick={startCamera}
                className="relative inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 px-6 py-2.5 text-xs font-medium hover:bg-white transition cursor-pointer disabled:opacity-60"
              >
                {loadingModel ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Opening camera...
                  </>
                ) : (
                  <>
                    <Camera className="h-3.5 w-3.5" /> Open Camera
                  </>
                )}
              </button>
            </div>
          )}

          {/* Subtle Floating Bottom Bar */}
          {cameraActive && (
            <div className="absolute bottom-3.5 inset-x-3.5 flex flex-wrap items-center justify-between gap-2">
              {/* Single calm status pill */}
              <div className="inline-flex items-center gap-2 rounded-full bg-black/65 border border-white/10 px-3.5 py-1.5 text-xs text-zinc-200 backdrop-blur-md">
                <span
                  className={`h-2 w-2 rounded-full ${
                    recording
                      ? "bg-rose-500 mirror-breathe"
                      : telemetry.detected
                        ? "bg-emerald-400"
                        : "bg-zinc-500"
                  }`}
                />
                {recording ? (
                  <span className="font-mono text-rose-200">
                    Recording {formatTime(elapsedSec)}
                  </span>
                ) : telemetry.detected ? (
                  <span>
                    Calm <span className="font-mono text-zinc-100">{calmPct}%</span>
                    <span className="text-zinc-500 mx-1.5">·</span>
                    <span className="text-zinc-400">{gazeLabel}</span>
                  </span>
                ) : (
                  <span className="text-zinc-400">Settling in...</span>
                )}
              </div>

              {/* Clean minimal pill controls */}
              <div className="flex items-center gap-1.5 rounded-full bg-black/65 border border-white/10 p-1 backdrop-blur-md">
                {!recording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-3.5 py-1 text-xs font-medium hover:bg-white transition cursor-pointer"
                  >
                    <Circle className="h-2.5 w-2.5 fill-rose-500 text-rose-500" />
                    Record
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 text-white px-3.5 py-1 text-xs font-medium hover:bg-rose-400 transition cursor-pointer"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                    Stop
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowOverlay((v) => !v);
                    sfx.tick(500);
                  }}
                  title={showOverlay ? "Hide soft overlay" : "Show soft overlay"}
                  className={`rounded-full p-1.5 transition cursor-pointer ${
                    showOverlay
                      ? "text-zinc-100 bg-white/10"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {showOverlay ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowTelemetry((v) => !v);
                    sfx.tick(540);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] transition cursor-pointer ${
                    showTelemetry
                      ? "bg-white/12 text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  <Activity className="h-3 w-3" />
                  Body cues
                </button>

                <button
                  type="button"
                  onClick={stopCamera}
                  title="Close camera"
                  className="rounded-full p-1.5 text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                >
                  <CameraOff className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Optional Body Cues Drawer - hidden by default for calm simplicity */}
        {showTelemetry && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>Gentle body &amp; voice cues (100% private &amp; local)</span>
              {autoSyncedOnce && (
                <span className="text-zinc-400 font-mono">Quietly synced to your reflection</span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono">
              {/* 01 / Face Mesh & Pose */}
              <div className="space-y-2 border-r-0 md:border-r border-white/[0.06] md:pr-4">
                <div className="flex justify-between text-[10px] text-zinc-500">
                  <span>01 · MESH &amp; POSE</span>
                  <span>478 PTS</span>
                </div>
                <div className="flex items-center gap-3">
                  <canvas
                    ref={miniCanvasRef}
                    width={92}
                    height={76}
                    className="rounded-lg bg-black/60 border border-white/[0.05] shrink-0"
                  />
                  <div className="space-y-1 text-[11px] text-zinc-400">
                    <div>
                      Pitch <span className="text-zinc-200">{telemetry.pose.pitch}°</span>
                    </div>
                    <div>
                      Yaw <span className="text-zinc-200">{telemetry.pose.yaw}°</span>
                    </div>
                    <div>
                      Roll <span className="text-zinc-200">{telemetry.pose.roll}°</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 02 / Dual Iris & Gaze Path */}
              <div className="space-y-2 border-r-0 md:border-r border-white/[0.06] md:pr-4">
                <div className="flex justify-between text-[10px] text-zinc-500">
                  <span>02 · DUAL IRIS</span>
                  <span>{telemetry.signals.gazeStability}% STABLE</span>
                </div>
                <svg viewBox="0 0 140 38" className="w-full h-9 overflow-visible">
                  <path
                    d="M 8 19 Q 36 4 64 19 Q 36 34 8 19 Z"
                    fill="rgba(255,255,255,0.03)"
                    stroke="rgba(255,255,255,0.25)"
                    strokeWidth="1"
                  />
                  <circle
                    cx={36 + telemetry.iris.leftX * 12}
                    cy={19 + telemetry.iris.leftY * 6}
                    r="5.5"
                    fill="rgba(167,243,208,0.16)"
                    stroke="rgba(228,228,231,0.75)"
                    strokeWidth="1"
                  />
                  <circle
                    cx={36 + telemetry.iris.leftX * 12}
                    cy={19 + telemetry.iris.leftY * 6}
                    r="1.6"
                    fill="#a7f3d0"
                  />

                  <path
                    d="M 76 19 Q 104 4 132 19 Q 104 34 76 19 Z"
                    fill="rgba(255,255,255,0.03)"
                    stroke="rgba(255,255,255,0.25)"
                    strokeWidth="1"
                  />
                  <circle
                    cx={104 + telemetry.iris.rightX * 12}
                    cy={19 + telemetry.iris.rightY * 6}
                    r="5.5"
                    fill="rgba(167,243,208,0.16)"
                    stroke="rgba(228,228,231,0.75)"
                    strokeWidth="1"
                  />
                  <circle
                    cx={104 + telemetry.iris.rightX * 12}
                    cy={19 + telemetry.iris.rightY * 6}
                    r="1.6"
                    fill="#a7f3d0"
                  />
                </svg>

                <svg
                  viewBox="0 0 120 26"
                  className="w-full h-6 rounded bg-black/50 border border-white/[0.05]"
                >
                  <line x1="60" y1="0" x2="60" y2="26" stroke="rgba(255,255,255,0.06)" />
                  <line x1="0" y1="13" x2="120" y2="13" stroke="rgba(255,255,255,0.06)" />
                  {gazePath.length > 1 && (
                    <path
                      d={gazePath
                        .map((p, idx) => {
                          const gx = 60 + p.x * 46;
                          const gy = 13 + p.y * 10;
                          return `${idx === 0 ? "M" : "L"}${gx.toFixed(1)},${gy.toFixed(1)}`;
                        })
                        .join(" ")}
                      fill="none"
                      stroke="rgba(228,228,231,0.45)"
                      strokeWidth="1.1"
                    />
                  )}
                  {gazePath.length > 0 && (
                    <circle
                      cx={60 + gazePath[gazePath.length - 1].x * 46}
                      cy={13 + gazePath[gazePath.length - 1].y * 10}
                      r="2.2"
                      fill="#6ee7b7"
                    />
                  )}
                </svg>
              </div>

              {/* 03 / Somatic & Vocal Signals */}
              <div className="space-y-2">
                <div className="flex justify-between text-[10px] text-zinc-500">
                  <span>03 · SIGNALS</span>
                  <span>{audioLive.speechRateWpm} WPM</span>
                </div>
                <div className="space-y-1.5 text-[10px] text-zinc-400">
                  <div className="flex items-center justify-between gap-2">
                    <span>Brow</span>
                    <MiniSparkline values={sparks.brow} stroke="rgba(228,228,231,0.7)" />
                    <span className="w-8 text-right text-zinc-200">
                      {telemetry.signals.browTension}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Jaw / Lip</span>
                    <MiniSparkline values={sparks.jaw} stroke="rgba(228,228,231,0.7)" />
                    <span className="w-8 text-right text-zinc-200">
                      {telemetry.signals.jawBracing}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Blink/m</span>
                    <MiniSparkline values={sparks.blink} stroke="rgba(161,161,170,0.65)" />
                    <span className="w-8 text-right text-zinc-200">
                      {telemetry.signals.blinkRatePerMin}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Voice</span>
                    <MiniSparkline values={sparks.vocal} stroke="rgba(110,231,183,0.75)" />
                    <span className="w-8 text-right text-zinc-200">
                      {audioLive.stressCorrelate}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Recorded Video Preview */}
      {previewUrl && !recording && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-300">
              Captured ({capturedMetrics?.durationSec ?? elapsedSec}s)
              {capturedMetrics?.calmnessIndex !== undefined && (
                <span className="text-zinc-500 font-mono ml-2">
                  · Calm {capturedMetrics.calmnessIndex}% · {capturedMetrics.speechRateWpm} WPM
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={clearCaptured}
              className="inline-flex items-center gap-1 text-zinc-500 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </button>
          </div>
          <video src={previewUrl} controls className="w-full max-h-56 rounded-xl bg-black" />
        </div>
      )}
    </div>
  );
}
