"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2 } from "lucide-react";
import { LocalProsodyTracker } from "@/lib/prosody/analyzer";
import type { ProsodyMetrics } from "@/types/mirror";
import { audioSanctuary } from "@/lib/audioController";
import { sfx } from "@/lib/sfx";

interface Props {
  onCaptured: (result: {
    blob: Blob | null;
    mediaType: "audio" | "video" | null;
    prosody: ProsodyMetrics | null;
  }) => void;
}

export function MediaRecorderPanel({ onCaptured }: Props) {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [finalProsody, setFinalProsody] = useState<ProsodyMetrics | null>(null);
  const [live, setLive] = useState({
    level: 0,
    pitchHz: 0,
    speechRateWpm: 0,
    stressCorrelate: 0,
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const trackerRef = useRef<LocalProsodyTracker | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const startAudioRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";

      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);

        const prosody = trackerRef.current ? trackerRef.current.stop() : null;
        setFinalProsody(prosody);
        onCaptured({ blob, mediaType: "audio", prosody });

        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      trackerRef.current = new LocalProsodyTracker();
      trackerRef.current.start(stream, {
        onLiveUpdate: (metrics) => setLive(metrics),
      });

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setElapsedSec(0);
      setRecording(true);
      audioSanctuary.setRecordingActive(true);
      sfx.tick(600);

      timerRef.current = setInterval(() => {
        setElapsedSec((s) => s + 1);
      }, 1000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Microphone access denied. Check macOS permissions."
      );
    }
  };

  const stopAudioRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
    audioSanctuary.setRecordingActive(false);
    sfx.tick(420);
  };

  const clearAudio = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setFinalProsody(null);
    onCaptured({ blob: null, mediaType: null, prosody: null });
    sfx.tick(340);
  };

  const formatTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-3 border-t border-white/[0.06] pt-4">
      <div className="flex flex-wrap items-center gap-3">
        {!recording ? (
          <button
            type="button"
            onClick={startAudioRecording}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 px-4 py-1.5 text-xs font-medium hover:bg-white transition cursor-pointer"
          >
            <Mic className="h-3.5 w-3.5" />
            {previewUrl ? "Re-record voice" : "Record voice note"}
          </button>
        ) : (
          <button
            type="button"
            onClick={stopAudioRecording}
            className="inline-flex items-center gap-2 rounded-full bg-rose-500 text-white px-4 py-1.5 text-xs font-medium hover:bg-rose-400 transition cursor-pointer"
          >
            <Square className="h-3 w-3 fill-current" />
            Stop · {formatTime(elapsedSec)}
          </button>
        )}

        {recording ? (
          <div className="flex flex-1 items-center gap-3 min-w-[180px]">
            <div className="flex h-6 flex-1 items-center gap-1">
              {Array.from({ length: 20 }).map((_, idx) => {
                const barH = Math.max(
                  18,
                  Math.min(100, Math.round(live.level * 120 * (0.5 + ((idx * 7) % 10) / 15)))
                );
                return (
                  <div
                    key={idx}
                    style={{ height: `${barH}%` }}
                    className="w-1 rounded-full bg-zinc-300/70 transition-all duration-75"
                  />
                );
              })}
            </div>
            <span className="text-[11px] font-mono text-zinc-500 whitespace-nowrap">
              {live.speechRateWpm} wpm
            </span>
          </div>
        ) : (
          <span className="text-xs text-zinc-500">
            Transcribed locally via whisper.cpp
          </span>
        )}
      </div>

      {error && (
        <div className="text-xs text-rose-300">{error}</div>
      )}

      {previewUrl && !recording && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-mono text-[11px]">
              Voice captured ({finalProsody?.durationSec ?? elapsedSec}s ·{" "}
              {finalProsody?.speechRateWpm ?? 0} WPM)
            </span>
            <button
              type="button"
              onClick={clearAudio}
              className="inline-flex items-center gap-1 text-zinc-500 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </button>
          </div>
          <audio src={previewUrl} controls className="w-full h-9" />
        </div>
      )}
    </div>
  );
}
