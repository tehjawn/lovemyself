"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Feather,
  Flower2,
  History,
  Loader2,
  MessageCircleHeart,
  Mic,
  MoreHorizontal,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { UndoToast } from "@/components/UndoToast";
import {
  audioSanctuary,
  DEFAULT_VOICE_SPEED,
  formatVoiceSpeed,
} from "@/lib/audioController";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { sfx } from "@/lib/sfx";
import { popReadySentences } from "@/lib/textStream";
import { isWebMode } from "@/lib/webStore";
import type { SoftSpotRecord } from "@/types/mirror";

type TalkMode = "reflect" | "roleplay";

interface TalkSession {
  id: string;
  title: string;
  mode: TalkMode;
  includeContext: boolean;
  createdAt: string;
  updatedAt: string;
}

interface TalkMessage {
  id: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

const TALK_TTS_KEY = "mirror_talk_tts_enabled_v1";
const MIN_THINK_PAUSE_MS = 680;

const REFLECT_THINK_PHRASES = [
  "Taking that in...",
  "Sitting with that for a moment...",
  "Finding gentle words...",
];

const ROLEPLAY_THINK_PHRASES = [
  "Stepping into the moment...",
  "Thinking how they might respond...",
  "Staying in the scene...",
];

const UNIVERSAL_STARTERS: { label: string; prompt: string; mode: TalkMode }[] = [
  {
    label: "Something from today is still sitting with me",
    prompt:
      "Something happened today that's still sitting with me and I want to untangle it.",
    mode: "reflect",
  },
  {
    label: "Help me figure out what I actually want to say",
    prompt:
      "I have something important to bring up with someone, and I want help finding calm, honest words.",
    mode: "reflect",
  },
  {
    label: "Rehearse a tough conversation",
    prompt:
      "I'd like to rehearse a tricky conversation before I have it. Can we role-play it together?",
    mode: "roleplay",
  },
];

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

function formatMessageTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function TalkView() {
  const webMode = isWebMode();

  const [sessions, setSessions] = useState<TalkSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TalkMessage[]>([]);
  const [softSpots, setSoftSpots] = useState<SoftSpotRecord[]>([]);
  const [ollamaReady, setOllamaReady] = useState<boolean | null>(null);
  const [ollamaModel, setOllamaModel] = useState<string>("qwen2.5:14b");
  const [whisperReady, setWhisperReady] = useState<boolean>(true);

  const [mode, setMode] = useState<TalkMode>("reflect");
  const [includeContext, setIncludeContext] = useState(true);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [voiceSpeed, setVoiceSpeed] = useState(DEFAULT_VOICE_SPEED);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [audioSpeaking, setAudioSpeaking] = useState(false);

  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [thinkPhraseIdx, setThinkPhraseIdx] = useState(0);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showMobileOptions, setShowMobileOptions] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Soft 5-second Undo state when deleting a past talk
  const [pendingDeleteSession, setPendingDeleteSession] = useState<{
    session: TalkSession;
    index: number;
    wasActive: boolean;
    savedMessages: TalkMessage[];
  } | null>(null);
  const deleteSessionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDeleteSessionRef = useRef<{
    session: TalkSession;
    index: number;
    wasActive: boolean;
    savedMessages: TalkMessage[];
  } | null>(null);

  const commitPendingSessionDelete = (sessionId: string) => {
    void fetch(`/api/talk?sessionId=${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    });
  };

  // Scroll state (Gemini/Claude-style smart autoscroll + Jump to latest)
  const [showJumpButton, setShowJumpButton] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);

  // Voice input (STT via local whisper.cpp)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingCancelledRef = useRef(false);

  // Quick inline save to Small Wins or Soft Spots
  const [quickSaveType, setQuickSaveType] = useState<"win" | "softspot" | null>(null);
  const [quickSaveText, setQuickSaveText] = useState("");
  const [quickSaveDone, setQuickSaveDone] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const ttsEnabledRef = useRef(true);

  const talkDraft = useAutoDraft(
    "talk_composer",
    { input, mode, quickSaveType, quickSaveText },
    {
      isEmpty: (d) => !d.input.trim() && !d.quickSaveText.trim(),
    }
  );

  // Restore any unsaved Talk draft cleanly on mount
  useEffect(() => {
    const saved = readDraft<{
      input?: string;
      mode?: TalkMode;
      quickSaveType?: "win" | "softspot" | null;
      quickSaveText?: string;
    }>("talk_composer");
    if (saved?.data) {
      const hasContent = Boolean(saved.data.input?.trim() || saved.data.quickSaveText?.trim());
      if (saved.data.input) setInput(saved.data.input);
      if (saved.data.mode === "reflect" || saved.data.mode === "roleplay") {
        setMode(saved.data.mode);
      }
      if (saved.data.quickSaveText) {
        setQuickSaveText(saved.data.quickSaveText);
        if (saved.data.quickSaveType === "win" || saved.data.quickSaveType === "softspot") {
          setQuickSaveType(saved.data.quickSaveType);
        }
      }
      talkDraft.markHydrated(hasContent ? saved.updatedAt : null);
    } else {
      talkDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep TTS ref synced & hydrate preference from localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(TALK_TTS_KEY);
      if (saved === "false") {
        setTtsEnabled(false);
        ttsEnabledRef.current = false;
      } else if (saved === "true") {
        setTtsEnabled(true);
        ttsEnabledRef.current = true;
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    ttsEnabledRef.current = ttsEnabled;
  }, [ttsEnabled]);

  // Track global audioSanctuary speaking state & pace so Listen/Stop and speed chip stay accurate
  useEffect(() => {
    return audioSanctuary.subscribe((prefs, isSpeakingNow) => {
      setVoiceSpeed(prefs.voiceSpeed);
      setAudioSpeaking(isSpeakingNow);
      if (!isSpeakingNow) {
        setSpeakingMessageId(null);
      }
    });
  }, []);

  // Rotate gentle thinking phrases while waiting for first token
  useEffect(() => {
    if (!thinking) {
      setThinkPhraseIdx(0);
      return;
    }
    const interval = setInterval(() => {
      setThinkPhraseIdx((i) => i + 1);
    }, 2200);
    return () => clearInterval(interval);
  }, [thinking]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input]);

  // Cleanup active streams / microphone / pending deletes on unmount
  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (deleteSessionTimerRef.current) clearTimeout(deleteSessionTimerRef.current);
      if (pendingDeleteSessionRef.current) {
        commitPendingSessionDelete(pendingDeleteSessionRef.current.session.id);
      }
      audioSanctuary.setRecordingActive(false);
      audioSanctuary.stopSpeaking();
    };
  }, []);

  const loadTalkState = useCallback(async (sessionId?: string | null) => {
    try {
      const qs = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : "";
      const res = await fetch(`/api/talk${qs}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setSessions(data.sessions || []);
      if (sessionId) {
        setActiveSessionId(data.activeSessionId || null);
        setMessages(data.messages || []);
        const found = (data.sessions || []).find(
          (s: TalkSession) => s.id === data.activeSessionId
        );
        if (found) {
          setMode(found.mode);
          setIncludeContext(found.includeContext);
        }
      }
      if (data.ollama) {
        setOllamaReady(Boolean(data.ollama.reachable && data.ollama.modelInstalled));
        if (data.ollama.model) setOllamaModel(data.ollama.model);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (webMode) return;
    void loadTalkState();
    audioSanctuary.warmup();
    fetch("/api/soft-spots", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.softSpots) setSoftSpots(d.softSpots);
      })
      .catch(() => {});
    fetch("/api/stt", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.ready === "boolean") setWhisperReady(d.ready);
      })
      .catch(() => {});
  }, [webMode, loadTalkState]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setShowJumpButton(false);
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    isNearBottomRef.current = nearBottom;
    setShowJumpButton(!nearBottom && messages.length > 0);
  }, [messages.length]);

  useEffect(() => {
    if (isNearBottomRef.current) {
      scrollToBottom(streaming ? "auto" : "smooth");
    }
  }, [messages, thinking, streaming, scrollToBottom]);

  const toggleTts = () => {
    const next = !ttsEnabled;
    setTtsEnabled(next);
    ttsEnabledRef.current = next;
    try {
      window.localStorage.setItem(TALK_TTS_KEY, String(next));
    } catch {
      // ignore
    }
    if (!next) {
      audioSanctuary.stopSpeaking();
      setSpeakingMessageId(null);
    } else {
      audioSanctuary.warmup();
    }
    sfx.tick(next ? 600 : 420);
  };

  // ==================== VOICE RECORDING (LOCAL WHISPER STT) ====================
  const cleanupMicStream = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    audioSanctuary.setRecordingActive(false);
  };

  const startVoiceRecording = async () => {
    if (isRecording || transcribing || thinking || streaming) return;
    setError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setError("Microphone access isn't available in this browser.");
      return;
    }

    try {
      // Pause ambient music & voice output so nothing bleeds into whisper.cpp
      audioSanctuary.setRecordingActive(true);
      sfx.tick(560);

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recordingCancelledRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = recordingCancelledRef.current;
        const blobType = recorder.mimeType || "audio/webm";
        const chunks = [...audioChunksRef.current];
        audioChunksRef.current = [];
        cleanupMicStream();
        setIsRecording(false);
        setRecordingSeconds(0);

        if (wasCancelled || chunks.length === 0) return;

        const audioBlob = new Blob(chunks, { type: blobType });
        setTranscribing(true);
        try {
          const ext = blobType.includes("mp4") ? "m4a" : "webm";
          const form = new FormData();
          form.append("audio", audioBlob, `voice-note.${ext}`);

          const res = await fetch("/api/stt", {
            method: "POST",
            body: form,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.error || "Could not transcribe voice note.");
          }
          const transcript = (data.transcript || "").trim();
          if (transcript) {
            setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
            sfx.chime();
            setTimeout(() => textareaRef.current?.focus(), 40);
          } else {
            setError("Didn't catch any words - feel free to try again.");
          }
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Could not transcribe voice note."
          );
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      cleanupMicStream();
      setIsRecording(false);
      setError("Could not access microphone. Check macOS Microphone permissions.");
    }
  };

  const stopVoiceRecording = (cancel = false) => {
    recordingCancelledRef.current = cancel;
    sfx.tick(cancel ? 380 : 520);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      cleanupMicStream();
      setIsRecording(false);
      setRecordingSeconds(0);
    }
  };

  // ==================== HOSTED WEB MODE PREVIEW ====================
  if (webMode) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto -mx-3 px-4 sm:-mx-4 sm:px-6 py-6">
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-3xl mx-auto space-y-8"
        >
          <div className="text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
              <MessageCircleHeart className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h1 className="text-3xl text-zinc-50">Talk</h1>
              <p className="text-sm text-zinc-400 max-w-lg mx-auto leading-relaxed">
                A quiet, private conversation space powered 100% locally on your Mac via Ollama,
                with offline voice input (whisper.cpp) and warm voice replies (Kokoro-82M).
                Nothing you share ever leaves your device.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <a
                href="https://github.com/tehjawn/lovemyself/releases/latest/download/LoveMyself-macOS.dmg"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition"
              >
                <Download className="h-3.5 w-3.5" /> Download Mac App (.dmg)
              </a>
              <a
                href="https://github.com/tehjawn/lovemyself#run-fully-offline-on-apple-silicon-mac-full-local-ai-stack"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-5 py-2.5 text-xs text-zinc-200 hover:bg-white/[0.05] transition"
              >
                Run locally on GitHub <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Calm Preview Card */}
          <div className="mirror-card rounded-3xl p-6 space-y-5 opacity-90">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-2 text-zinc-300 font-medium">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                Reflect &amp; Role-play modes
              </span>
              <span>100% offline · Ollama · Voice</span>
            </div>

            <div className="space-y-4 text-sm">
              <div className="flex justify-end">
                <div className="max-w-md rounded-2xl rounded-br-sm bg-white/[0.07] px-4 py-3 text-zinc-100">
                  My friend cancelled dinner last minute and I felt way more stung than I expected.
                </div>
              </div>
              <div className="max-w-lg space-y-1 text-zinc-300 leading-relaxed font-serif-soft text-base">
                <p>
                  That sting makes total sense when you were looking forward to feeling close.
                  Sometimes a last-minute change sets off an old pattern faster than logic can catch up.
                </p>
                <p className="text-zinc-200">
                  What story went through your head in the first ten seconds after you saw their text?
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4 text-xs text-zinc-500">
              <span className="rounded-full bg-white/[0.03] px-3 py-1">
                Speak with local whisper.cpp
              </span>
              <span className="rounded-full bg-white/[0.03] px-3 py-1">
                Optional warm voice replies
              </span>
              <span className="rounded-full bg-white/[0.03] px-3 py-1">
                Remembers your saved patterns locally
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // ==================== STOP GENERATING ====================
  const stopGenerating = () => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    audioSanctuary.stopSpeaking();
    setSpeakingMessageId(null);
    setThinking(false);
    setStreaming(false);
    sfx.tick(420);
  };

  // ==================== LOCAL STREAMING SEND ====================
  const sendMessage = async (textOverride?: string, modeOverride?: TalkMode) => {
    const text = (textOverride ?? input).trim();
    if (!text || thinking || streaming || isRecording || transcribing) return;

    const activeMode = modeOverride ?? mode;
    if (modeOverride && modeOverride !== mode) {
      setMode(modeOverride);
    }

    audioSanctuary.stopSpeaking();
    setSpeakingMessageId(null);
    setError(null);
    setInput("");
    talkDraft.clearNow();
    setQuickSaveType(null);
    setQuickSaveDone(null);
    sfx.tick(560);

    const tempUserId = `tmp-u-${Date.now()}`;
    const tempAssistantId = `tmp-a-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const sentAtMs = Date.now();

    isNearBottomRef.current = true;
    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        sessionId: activeSessionId || "pending",
        role: "user",
        content: text,
        createdAt: nowIso,
      },
    ]);
    setThinking(true);

    const controller = new AbortController();
    streamAbortRef.current = controller;

    // Prepare sentence-level streaming TTS if voice reply is ON
    const speechRunId = ttsEnabledRef.current
      ? audioSanctuary.beginStreamSpeech()
      : null;
    let speechBuffer = "";

    let startedAssistant = false;
    let pendingPreRevealText = "";
    let resolvedSessionId = activeSessionId;

    const revealAssistantWithText = (initialText: string) => {
      startedAssistant = true;
      setThinking(false);
      setStreaming(true);
      setMessages((prev) => [
        ...prev,
        {
          id: tempAssistantId,
          sessionId: resolvedSessionId || "pending",
          role: "assistant",
          content: initialText,
          createdAt: new Date().toISOString(),
        },
      ]);
      if (speechRunId !== null && ttsEnabledRef.current) {
        setSpeakingMessageId(tempAssistantId);
      }
    };

    try {
      const res = await fetch("/api/talk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          sessionId: activeSessionId,
          message: text,
          mode: activeMode,
          includeContext,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Could not reach local Ollama.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let ev: {
            type: string;
            sessionId?: string;
            text?: string;
            assistantMessageId?: string;
            sessions?: TalkSession[];
            error?: string;
          };
          try {
            ev = JSON.parse(trimmed);
          } catch {
            continue;
          }

          if (ev.type === "meta" && ev.sessionId) {
            resolvedSessionId = ev.sessionId;
            setActiveSessionId(ev.sessionId);
          } else if (ev.type === "delta" && ev.text) {
            // Queue complete sentences for live TTS immediately (even during gentle pause)
            if (speechRunId !== null && ttsEnabledRef.current) {
              speechBuffer += ev.text;
              const { sentences, rest } = popReadySentences(speechBuffer);
              speechBuffer = rest;
              for (const s of sentences) {
                audioSanctuary.enqueueSentence(s, speechRunId, { force: true });
              }
            }

            if (!startedAssistant) {
              pendingPreRevealText += ev.text;
              const elapsed = Date.now() - sentAtMs;
              if (elapsed < MIN_THINK_PAUSE_MS) {
                // Keep showing the calm thinking cue briefly so replies feel thoughtful
                await new Promise((r) =>
                  setTimeout(r, Math.max(0, MIN_THINK_PAUSE_MS - elapsed))
                );
                if (controller.signal.aborted) break;
              }
              revealAssistantWithText(pendingPreRevealText);
              pendingPreRevealText = "";
            } else {
              const chunk = ev.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...m, content: m.content + chunk }
                    : m
                )
              );
            }
          } else if (ev.type === "done") {
            if (!startedAssistant && pendingPreRevealText) {
              revealAssistantWithText(pendingPreRevealText);
              pendingPreRevealText = "";
            }
            if (ev.sessions) setSessions(ev.sessions);
            if (ev.assistantMessageId) {
              const finalId = ev.assistantMessageId;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId ? { ...m, id: finalId } : m
                )
              );
              setSpeakingMessageId((curr) =>
                curr === tempAssistantId ? finalId : curr
              );
            }
          } else if (ev.type === "error") {
            throw new Error(ev.error || "Conversation interrupted");
          }
        }
      }

      // Flush any trailing text if stream closed before minimum pause elapsed
      if (!startedAssistant && pendingPreRevealText && !controller.signal.aborted) {
        revealAssistantWithText(pendingPreRevealText);
      }

      // Flush final sentence to Kokoro TTS
      if (
        speechRunId !== null &&
        ttsEnabledRef.current &&
        !controller.signal.aborted &&
        speechBuffer.trim()
      ) {
        audioSanctuary.enqueueSentence(speechBuffer.trim(), speechRunId, {
          force: true,
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        // User intentionally pressed Stop
      } else {
        if (!startedAssistant) {
          // Server was unreachable before replying - restore user's text safely in composer
          setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
          setInput(text);
        }
        const msg = err instanceof Error ? err.message : "Could not send message";
        setError(
          !startedAssistant
            ? `${msg} Your draft is safely kept below.`
            : msg
        );
      }
    } finally {
      streamAbortRef.current = null;
      setThinking(false);
      setStreaming(false);
    }
  };

  const startNewTalk = () => {
    streamAbortRef.current?.abort();
    setActiveSessionId(null);
    setMessages([]);
    setError(null);
    setQuickSaveType(null);
    setQuickSaveDone(null);
    setShowHistory(false);
    setShowJumpButton(false);
    audioSanctuary.stopSpeaking();
    setSpeakingMessageId(null);
    sfx.tick(500);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const openSession = async (session: TalkSession) => {
    streamAbortRef.current?.abort();
    audioSanctuary.stopSpeaking();
    setSpeakingMessageId(null);
    setShowHistory(false);
    setError(null);
    setQuickSaveType(null);
    setQuickSaveDone(null);
    sfx.tick(520);
    await loadTalkState(session.id);
    setTimeout(() => scrollToBottom("auto"), 40);
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const index = sessions.findIndex((s) => s.id === id);
    if (index === -1) return;
    const target = sessions[index];

    if (deleteSessionTimerRef.current) clearTimeout(deleteSessionTimerRef.current);
    if (pendingDeleteSessionRef.current) {
      commitPendingSessionDelete(pendingDeleteSessionRef.current.session.id);
    }

    sfx.tick(340);
    const wasActive = activeSessionId === id;
    const savedMessages = wasActive ? [...messages] : [];

    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (wasActive) {
      setActiveSessionId(null);
      setMessages([]);
    }

    const nextPending = { session: target, index, wasActive, savedMessages };
    pendingDeleteSessionRef.current = nextPending;
    setPendingDeleteSession(nextPending);

    deleteSessionTimerRef.current = setTimeout(() => {
      if (pendingDeleteSessionRef.current?.session.id === target.id) {
        commitPendingSessionDelete(target.id);
        pendingDeleteSessionRef.current = null;
        setPendingDeleteSession(null);
      }
    }, 5000);
  };

  const handleUndoSessionDelete = () => {
    if (!pendingDeleteSessionRef.current) return;
    if (deleteSessionTimerRef.current) clearTimeout(deleteSessionTimerRef.current);
    const { session, index, wasActive, savedMessages } = pendingDeleteSessionRef.current;
    pendingDeleteSessionRef.current = null;
    setPendingDeleteSession(null);
    sfx.chime();
    setSessions((prev) => {
      if (prev.some((s) => s.id === session.id)) return prev;
      const copy = [...prev];
      copy.splice(Math.min(index, copy.length), 0, session);
      return copy;
    });
    if (wasActive) {
      setActiveSessionId(session.id);
      setMessages(savedMessages);
    }
  };

  const handleDismissSessionUndo = () => {
    if (deleteSessionTimerRef.current) clearTimeout(deleteSessionTimerRef.current);
    if (pendingDeleteSessionRef.current) {
      commitPendingSessionDelete(pendingDeleteSessionRef.current.session.id);
      pendingDeleteSessionRef.current = null;
    }
    setPendingDeleteSession(null);
  };

  const handleCopyMessage = async (msg: TalkMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      sfx.tick(600);
      setTimeout(() => {
        setCopiedId((curr) => (curr === msg.id ? null : curr));
      }, 1800);
    } catch {
      // ignore
    }
  };

  const handleSpeakToggleMessage = (msg: TalkMessage) => {
    if (speakingMessageId === msg.id && audioSpeaking) {
      audioSanctuary.stopSpeaking();
      setSpeakingMessageId(null);
      sfx.tick(420);
      return;
    }
    setSpeakingMessageId(msg.id);
    sfx.tick(560);
    void audioSanctuary.speak(msg.content, { force: true });
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickSaveText.trim();
    if (!cleaned || !quickSaveType) return;

    if (quickSaveType === "win") {
      const res = await fetch("/api/wins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: cleaned, sticker: "sprout" }),
      });
      if (res.ok) {
        sfx.chime();
        setQuickSaveDone("Saved to Small Wins");
        setQuickSaveText("");
        setQuickSaveType(null);
      }
    } else {
      const res = await fetch("/api/soft-spots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: cleaned, emblem: "pebble", stage: "tender" }),
      });
      if (res.ok) {
        sfx.chime();
        setQuickSaveDone("Saved to Patterns");
        setQuickSaveText("");
        setQuickSaveType(null);
      }
    }
  };

  const activePhrases =
    mode === "roleplay" ? ROLEPLAY_THINK_PHRASES : REFLECT_THINK_PHRASES;
  const activeThinkPhrase = activePhrases[thinkPhraseIdx % activePhrases.length];

  return (
    <div className="flex flex-1 min-h-0 flex-col w-full max-w-3xl mx-auto">
      {/* ==================== 1. ANCHORED TOP HEADER ==================== */}
      <div className="shrink-0 pt-3 sm:pt-5 pb-3 border-b border-[var(--border-subtle)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          {/* Reflect | Role-play Mode Switch */}
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1 text-xs shrink-0">
            <button
              type="button"
              onClick={() => {
                setMode("reflect");
                sfx.tick(520);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 font-medium transition cursor-pointer ${
                mode === "reflect"
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              <MessageCircleHeart className="h-3.5 w-3.5" />
              Reflect
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("roleplay");
                sfx.tick(560);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 font-medium transition cursor-pointer ${
                mode === "roleplay"
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Role-play
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Voice Reply (TTS) On/Off Toggle + Compact Split Pace Chip */}
            <div
              className={`inline-flex items-center rounded-full border transition ${
                ttsEnabled
                  ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <button
                type="button"
                onClick={toggleTts}
                title={
                  ttsEnabled
                    ? "Replies will be read aloud softly as they arrive (click to mute)"
                    : "Voice replies are muted (click to speak replies aloud)"
                }
                aria-label={ttsEnabled ? "Mute voice replies" : "Enable voice replies"}
                className="inline-flex items-center gap-1.5 rounded-l-full px-3 py-1.5 text-xs transition cursor-pointer"
              >
                {ttsEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">Voice {ttsEnabled ? "on" : "off"}</span>
              </button>

              {ttsEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    const next = audioSanctuary.cycleVoiceSpeed();
                    sfx.tick(520 + Math.round((next - 0.9) * 260));
                  }}
                  title="Tap to adjust voice speaking pace (0.9x - 1.4x)"
                  aria-label={`Voice speaking pace ${formatVoiceSpeed(voiceSpeed)} (click to change)`}
                  className="border-l border-emerald-400/25 rounded-r-full pl-2 pr-2.5 py-1.5 font-mono text-[11px] text-emerald-200/90 hover:text-emerald-50 hover:bg-emerald-400/10 transition cursor-pointer"
                >
                  {formatVoiceSpeed(voiceSpeed)}
                </button>
              )}
            </div>

            {/* Desktop Secondary Controls (inline on >= sm) */}
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIncludeContext((v) => !v);
                  sfx.tick(500);
                }}
                title="Include your saved Patterns & Self-Check focus so replies stay tailored to you"
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition cursor-pointer border ${
                  includeContext
                    ? "border-amber-400/30 bg-amber-500/10 text-amber-200"
                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span>My context {includeContext ? "on" : "off"}</span>
              </button>

              {sessions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowHistory((v) => !v);
                    sfx.tick(500);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition cursor-pointer ${
                    showHistory
                      ? "border-[var(--border-strong)] bg-white/[0.08] text-zinc-100"
                      : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Past ({sessions.length})</span>
                </button>
              )}

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={startNewTalk}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> New
                </button>
              )}
            </div>

            {/* Compact Mobile Overflow Button (keeps top bar strictly 1 slim row on phones) */}
            <div className="relative sm:hidden">
              <button
                type="button"
                onClick={() => {
                  setShowMobileOptions((v) => !v);
                  sfx.tick(500);
                }}
                aria-label="Conversation options"
                aria-expanded={showMobileOptions}
                className={`flex h-9 w-9 items-center justify-center rounded-full border transition cursor-pointer ${
                  showMobileOptions
                    ? "border-[var(--border-strong)] bg-white/[0.08] text-zinc-100"
                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300"
                }`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              <AnimatePresence>
                {showMobileOptions && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                    className="absolute right-0 top-11 z-40 w-52 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2 shadow-2xl space-y-1"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIncludeContext((v) => !v);
                        sfx.tick(500);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                        My context
                      </span>
                      <span className={includeContext ? "text-emerald-300" : "text-zinc-500"}>
                        {includeContext ? "On" : "Off"}
                      </span>
                    </button>

                    {sessions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowHistory((v) => !v);
                          setShowMobileOptions(false);
                          sfx.tick(500);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <History className="h-3.5 w-3.5 text-zinc-400" />
                          Past talks
                        </span>
                        <span className="text-zinc-500">{sessions.length}</span>
                      </button>
                    )}

                    {messages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowMobileOptions(false);
                          startNewTalk();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5 text-zinc-400" />
                        Start fresh
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Collapsible Past Conversations Drawer */}
        <AnimatePresence>
          {showHistory && sessions.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="mirror-card rounded-2xl p-3 space-y-1 max-h-56 overflow-y-auto">
                <div className="flex items-center justify-between px-2 py-1 text-xs text-zinc-500">
                  <span>Past private talks</span>
                  <button
                    type="button"
                    onClick={startNewTalk}
                    className="text-emerald-300 hover:text-emerald-200 cursor-pointer"
                  >
                    + Start fresh
                  </button>
                </div>
                {sessions.map((s) => {
                  const active = s.id === activeSessionId;
                  return (
                    <div
                      key={s.id}
                      onClick={() => openSession(s)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") void openSession(s);
                      }}
                      className={`group flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs transition cursor-pointer ${
                        active
                          ? "bg-white/[0.08] text-zinc-100"
                          : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="truncate">{s.title}</span>
                        <span className="text-[11px] text-zinc-500 shrink-0">
                          · {s.mode === "roleplay" ? "Role-play" : "Reflect"} ·{" "}
                          {formatShortDate(s.updatedAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => deleteSession(s.id, e)}
                        className="opacity-60 sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 rounded-md p-1.5 text-zinc-500 hover:text-rose-300 transition cursor-pointer shrink-0"
                        title="Delete talk"
                        aria-label="Delete talk"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {ollamaReady === false && (
          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              Local Ollama ({ollamaModel}) is currently paused or offline. Start Ollama to chat privately.
            </span>
            <Link href="/vault" className="underline hover:text-amber-100">
              Check Settings
            </Link>
          </div>
        )}
      </div>

      {/* ==================== 2. INTERNAL SCROLLING CHAT WINDOW ==================== */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 min-h-0 overflow-y-auto -mx-3 px-4 sm:-mx-4 sm:px-6 py-6"
        >
          {messages.length === 0 && !thinking ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="min-h-full flex flex-col items-center justify-center text-center space-y-5 sm:space-y-6 pt-6 pb-4"
            >
              {/* Breathing Presence Orb (radial gradient avoids GPU blur-box clipping) */}
              <div className="relative flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center">
                <motion.div
                  aria-hidden
                  animate={{
                    scale: [1, 1.16, 1],
                    opacity: [0.45, 0.82, 0.45],
                  }}
                  transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
                  style={{
                    background:
                      "radial-gradient(circle, rgba(153,167,141,0.34) 0%, rgba(153,167,141,0.12) 45%, rgba(153,167,141,0) 72%)",
                  }}
                  className="pointer-events-none absolute -inset-6 rounded-full"
                />
                <motion.div
                  aria-hidden
                  animate={{ scale: [1, 1.06, 1] }}
                  transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
                  className="h-11 w-11 sm:h-12 sm:w-12 rounded-full border border-emerald-400/35 bg-emerald-400/12 flex items-center justify-center"
                >
                  <div className="h-3 w-3 rounded-full bg-emerald-300/85" />
                </motion.div>
              </div>

              <div className="space-y-1.5 max-w-md mx-auto">
                <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
                  {mode === "roleplay"
                    ? "Who do you want to practice with?"
                    : "What's on your mind?"}
                </h1>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  {mode === "roleplay"
                    ? "Describe the person and moment, and we'll walk through it together at your pace."
                    : "No rush and no judgment - type or speak freely to untangle what you're feeling."}
                </p>
              </div>

              {/* Saved Pattern Quick Starters */}
              {softSpots.length > 0 && (
                <div className="space-y-2 max-w-2xl mx-auto">
                  <div className="text-xs text-zinc-500">From your Patterns</div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {softSpots.slice(0, 3).map((spot) => (
                      <button
                        key={spot.id}
                        type="button"
                        onClick={() =>
                          void sendMessage(
                            mode === "roleplay"
                              ? `I want to role-play a moment involving a pattern I'm working on: "${spot.title}". Can you help set up a realistic scene?`
                              : `A pattern I'm working on ("${spot.title}") has been coming up lately. Can we talk through it?`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/[0.08] hover:bg-amber-500/[0.15] px-3.5 py-1.5 text-xs text-amber-200 transition cursor-pointer max-w-[340px] sm:max-w-[420px]"
                      >
                        <Feather className="h-3 w-3 shrink-0" />
                        <span className="truncate">{spot.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Universal Gentle Starters */}
              <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
                {UNIVERSAL_STARTERS.map((st) => (
                  <button
                    key={st.label}
                    type="button"
                    onClick={() => void sendMessage(st.prompt, st.mode)}
                    className="rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] hover:border-[var(--border-strong)] px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs text-zinc-300 hover:text-zinc-50 transition cursor-pointer"
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="space-y-7 pb-4">
              {messages.map((msg, idx) => {
                const isUser = msg.role === "user";
                const isLastMessage = idx === messages.length - 1;
                const isActivelyStreamingThis = !isUser && streaming && isLastMessage;
                const isSpeakingThis = speakingMessageId === msg.id && audioSpeaking;

                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22 }}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {isUser ? (
                      <div className="max-w-[85%] sm:max-w-[74%] space-y-1">
                        <div className="rounded-3xl rounded-br-md border border-[var(--border-subtle)] bg-white/[0.065] px-5 py-3.5 text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </div>
                        <div className="text-right pr-2 text-[11px] text-zinc-500">
                          {formatMessageTime(msg.createdAt)}
                        </div>
                      </div>
                    ) : (
                      <div className="group max-w-[94%] sm:max-w-[86%] space-y-2.5">
                        {/* Subtle calm presence label */}
                        <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              isActivelyStreamingThis || isSpeakingThis
                                ? "bg-emerald-400 animate-pulse"
                                : "bg-emerald-400/55"
                            }`}
                          />
                          <span>
                            {mode === "roleplay" ? "Practice partner" : "LoveMyself"}
                          </span>
                          {!isActivelyStreamingThis && (
                            <span className="text-zinc-600">
                              · {formatMessageTime(msg.createdAt)}
                            </span>
                          )}
                        </div>

                        <div className="text-base text-zinc-100 leading-[1.72] whitespace-pre-wrap font-serif-soft">
                          {msg.content}
                          {isActivelyStreamingThis && (
                            <span
                              aria-hidden
                              className="inline-block ml-1 h-4 w-1.5 rounded-full bg-emerald-300/75 align-middle animate-pulse"
                            />
                          )}
                        </div>

                        {/* Subtle Gemini/Claude-style action row */}
                        {!isActivelyStreamingThis && msg.content && (
                          <div className="flex items-center gap-1 pt-0.5 opacity-70 group-hover:opacity-100 transition">
                            <button
                              type="button"
                              onClick={() => handleSpeakToggleMessage(msg)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] transition cursor-pointer ${
                                isSpeakingThis
                                  ? "bg-emerald-500/15 text-emerald-200"
                                  : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]"
                              }`}
                              title={isSpeakingThis ? "Stop reading" : "Listen softly"}
                            >
                              {isSpeakingThis ? (
                                <>
                                  <Square className="h-2.5 w-2.5 fill-current" /> Stop
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3 w-3" /> Listen
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg)}
                              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
                              title="Copy message"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-300" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> Copy
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}

              {/* Calm, Natural Thinking Indicator */}
              <AnimatePresence>
                {thinking && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -2 }}
                    className="flex items-start gap-3 py-2"
                  >
                    <div className="relative mt-0.5 flex h-6 w-6 items-center justify-center shrink-0">
                      <motion.span
                        aria-hidden
                        animate={{ scale: [0.92, 1.24, 0.92], opacity: [0.45, 0.9, 0.45] }}
                        transition={{
                          duration: 2.1,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                        style={{
                          background:
                            "radial-gradient(circle, rgba(153,167,141,0.44) 0%, rgba(153,167,141,0.15) 46%, rgba(153,167,141,0) 72%)",
                        }}
                        className="pointer-events-none absolute -inset-3 rounded-full"
                      />
                      <span className="relative h-2.5 w-2.5 rounded-full bg-emerald-300/90" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-xs text-zinc-300">
                        <AnimatePresence mode="wait">
                          <motion.span
                            key={activeThinkPhrase}
                            initial={{ opacity: 0, y: 3 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -3 }}
                            transition={{ duration: 0.25 }}
                          >
                            {activeThinkPhrase}
                          </motion.span>
                        </AnimatePresence>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {[0, 1, 2].map((i) => (
                          <motion.span
                            key={i}
                            animate={{
                              opacity: [0.25, 0.9, 0.25],
                              y: [0, -2.5, 0],
                            }}
                            transition={{
                              duration: 1.35,
                              repeat: Infinity,
                              delay: i * 0.2,
                              ease: "easeInOut",
                            }}
                            className="h-1.5 w-1.5 rounded-full bg-zinc-400"
                          />
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Floating "Jump to latest" pill when scrolled up */}
        <AnimatePresence>
          {showJumpButton && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              onClick={() => scrollToBottom("smooth")}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 backdrop-blur-md px-3.5 py-1.5 text-xs text-zinc-200 shadow-lg hover:bg-white/[0.1] transition cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              Jump to latest
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* ==================== 3. ANCHORED BOTTOM COMPOSER ==================== */}
      <div className="shrink-0 pt-2 pb-4 sm:pb-6 space-y-2.5 border-t border-[var(--border-subtle)]/60">
        {error && (
          <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-200/70 hover:text-rose-100 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Inline Quick-Save Bar (Small Win / Soft Spot) */}
        <AnimatePresence>
          {quickSaveType && (
            <motion.form
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              onSubmit={handleQuickSave}
              className="mirror-card composer-shell rounded-2xl p-2.5 pl-4 flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                value={quickSaveText}
                onChange={(e) => setQuickSaveText(e.target.value)}
                placeholder={
                  quickSaveType === "win"
                    ? "Name a small win from this talk..."
                    : "Name a pattern you just noticed..."
                }
                className="composer-field flex-1 bg-transparent px-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!quickSaveText.trim()}
                className="rounded-full bg-zinc-100 text-zinc-950 px-3.5 py-1.5 text-xs font-medium hover:bg-white transition cursor-pointer disabled:opacity-40"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setQuickSaveType(null)}
                className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Subtle Helper Actions once talking */}
        {messages.length >= 2 && !thinking && !streaming && !isRecording && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-2">
              {mode === "roleplay" && (
                <button
                  type="button"
                  onClick={() =>
                    void sendMessage(
                      "Pause character for a moment and coach me - what are two calm, honest ways I could respond here?"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/18 px-3 py-1 text-xs text-emerald-200 transition cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" /> Coach me
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setQuickSaveType("win");
                  setQuickSaveDone(null);
                  sfx.tick(520);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05] px-3 py-1 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                <Flower2 className="h-3 w-3 text-amber-300" /> Save a Small Win
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickSaveType("softspot");
                  setQuickSaveDone(null);
                  sfx.tick(520);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05] px-3 py-1 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                <Feather className="h-3 w-3 text-rose-300" /> Save a Pattern
              </button>
            </div>

            {quickSaveDone && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                <Check className="h-3.5 w-3.5" /> {quickSaveDone}
                <Link
                  href={quickSaveDone.includes("Win") ? "/wins" : "/patterns"}
                  className="ml-1 inline-flex items-center gap-0.5 underline"
                >
                  View <ArrowRight className="h-3 w-3" />
                </Link>
              </span>
            )}
          </div>
        )}

        {/* Subtle Restored Draft Indicator */}
        {talkDraft.restoredAt && (input.trim() || quickSaveText.trim()) && (
          <div className="flex justify-start px-1">
            <DraftRestoredPill
              restoredAt={talkDraft.restoredAt}
              label="Unsent draft restored"
              onDiscard={() => {
                setInput("");
                setQuickSaveText("");
                setQuickSaveType(null);
                talkDraft.clearNow();
                sfx.tick(440);
              }}
            />
          </div>
        )}

        {/* Calm Anchored Message Composer (with Voice STT + Stop Generating) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className={`mirror-card composer-shell rounded-3xl p-2.5 pl-5 ${
            isRecording
              ? "border-rose-400/45 bg-rose-500/[0.06]"
              : ""
          }`}
        >
          {isRecording ? (
            <div className="flex items-center justify-between gap-3 py-1.5 pr-1">
              <div className="flex items-center gap-3 min-w-0">
                <span className="relative flex h-3 w-3 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-65" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-400" />
                </span>
                <span className="text-sm text-zinc-100">Listening to you...</span>
                <span className="text-xs font-mono text-zinc-400">
                  {formatSeconds(recordingSeconds)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(true)}
                  className="rounded-full border border-[var(--border-subtle)] bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-xs text-zinc-300 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(false)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-1.5 text-xs font-medium transition cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" /> Done
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  transcribing
                    ? "Transcribing your voice softly..."
                    : mode === "roleplay"
                      ? "Say what you'd reply, or describe the situation..."
                      : "Write or speak freely... (Enter to send)"
                }
                disabled={thinking || streaming || transcribing}
                className="composer-field flex-1 resize-none bg-transparent py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none max-h-[168px] leading-relaxed"
              />

              {/* Voice Input (Local whisper.cpp STT) */}
              <button
                type="button"
                onClick={() => void startVoiceRecording()}
                disabled={thinking || streaming || transcribing || !whisperReady}
                aria-label="Speak your message"
                title={
                  whisperReady
                    ? "Speak naturally (transcribed 100% locally via whisper.cpp)"
                    : "Local whisper.cpp isn't ready yet - check Settings"
                }
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08] hover:text-zinc-50 transition cursor-pointer disabled:opacity-35 shrink-0"
              >
                {transcribing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              {/* Stop Generating OR Send Button */}
              {thinking || streaming ? (
                <button
                  type="button"
                  onClick={stopGenerating}
                  aria-label="Stop response"
                  title="Stop generating"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.09] text-zinc-100 hover:bg-white/[0.15] transition cursor-pointer shrink-0"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() || transcribing}
                  aria-label="Send message"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 hover:bg-white transition cursor-pointer disabled:opacity-35 shrink-0"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </form>

        <p className="text-center text-[11px] text-zinc-500">
          100% private offline reflection with {ollamaModel} - not a substitute for licensed therapy.
        </p>
      </div>

      <UndoToast
        open={Boolean(pendingDeleteSession)}
        message={
          pendingDeleteSession
            ? `Removed "${pendingDeleteSession.session.title}"`
            : ""
        }
        onUndo={handleUndoSessionDelete}
        onDismiss={handleDismissSessionUndo}
      />
    </div>
  );
}
