"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  History,
  Loader2,
  MessageCircleHeart,
  Mic,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { OurselvesVennMark } from "@/components/BrandSpaceSwitcher";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { SpeakButton } from "@/components/SpeakButton";
import { UndoToast } from "@/components/UndoToast";
import {
  formatPartnerLabels,
  getActiveCouplesSpaceId,
  getPersonalNames,
  speakerDisplayName,
  subscribeActiveCouplesSpaceId,
  subscribePersonalNames,
  type PartnerSpeaker,
  type PersonalNames,
} from "@/lib/appSpace";
import {
  audioSanctuary,
  DEFAULT_VOICE_SPEED,
  formatVoiceSpeed,
} from "@/lib/audioController";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { isChatSubmitKey } from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import { popReadySentences } from "@/lib/textStream";
import { isWebMode } from "@/lib/webStore";
import { PartnerSpeakerPill } from "@/modules/couples/components/PartnerSpeakerPill";
import type { CouplesTalkMessage, CouplesTalkSession } from "@/modules/couples/types";

const COUPLES_TTS_KEY = "loveourselves_talk_tts_v1";
const MIN_THINK_MS = 650;

const STARTERS = [
  {
    label: "Help us talk through a tender moment calmly",
    prompt:
      "We had a tender moment recently and want help slowing down so we both feel understood.",
    mode: "reflect" as const,
  },
  {
    label: "We feel a little out of sync this week",
    prompt:
      "Life has been busy and we feel a little disconnected lately. Can you guide a short check-in for us?",
    mode: "reflect" as const,
  },
  {
    label: "Practice asking for what we need kindly",
    prompt:
      "Help us practice phrasing a sensitive request plainly without blame or defensiveness.",
    mode: "rehearse" as const,
  },
];

const CouplesTalkMessageRow = React.memo(function CouplesTalkMessageRow({
  m,
  names,
  streaming,
  isCopied,
  onCopy,
}: {
  m: CouplesTalkMessage;
  names: PersonalNames;
  streaming: boolean;
  isCopied: boolean;
  onCopy: (id: string, content: string) => void;
}) {
  const isUser = m.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      {isUser ? (
        <div className="max-w-[84%] sm:max-w-[74%] space-y-1">
          <div className="text-right pr-2 text-[11px] text-zinc-400">
            {speakerDisplayName(m.speaker, names)}
          </div>
          <div className="rounded-3xl rounded-br-md border border-[var(--border-subtle)] bg-white/[0.065] px-5 py-3.5 text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
            {m.content}
          </div>
        </div>
      ) : (
        <div className="group max-w-[92%] sm:max-w-[85%] space-y-2">
          <div className="text-[11px] text-zinc-500">LoveOurselves</div>
          <div className="font-serif-soft text-base text-zinc-100 leading-[1.7] whitespace-pre-wrap">
            {m.content}
          </div>
          {!streaming && (
            <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition">
              <SpeakButton
                text={m.content}
                speechKey={`us-talk-msg-${m.id}`}
                variant="subtle"
                title="Listen softly"
              />
              <button
                type="button"
                onClick={() => onCopy(m.id, m.content)}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                {isCopied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" /> Copied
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
    </div>
  );
});

export function CouplesTalkView() {
  const webMode = isWebMode();

  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });
  const [speaker, setSpeaker] = useState<PartnerSpeaker>("together");
  const [mode, setMode] = useState<"reflect" | "rehearse">("reflect");
  const [includeContext, setIncludeContext] = useState(true);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  const [sessions, setSessions] = useState<CouplesTalkSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CouplesTalkMessage[]>([]);
  const [ollamaReady, setOllamaReady] = useState<boolean | null>(null);
  const [ollamaModel, setOllamaModel] = useState("qwen2.5:14b");

  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showJump, setShowJump] = useState(false);

  const handleCopyMessage = useCallback(async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // ignore
    }
  }, []);

  // Voice STT state
  const [isRecording, setIsRecording] = useState(false);
  const [voiceSpeed, setVoiceSpeed] = useState(DEFAULT_VOICE_SPEED);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);

  // Undo delete for past sessions
  const [pendingDelete, setPendingDelete] = useState<{
    session: CouplesTalkSession;
    index: number;
  } | null>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ session: CouplesTalkSession; index: number } | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const ttsRef = useRef(true);

  const talkDraft = useAutoDraft(
    "couples_talk_composer",
    { input, speaker, mode },
    { isEmpty: (d) => !d.input.trim() }
  );

  useEffect(() => {
    const saved = readDraft<{
      input?: string;
      speaker?: PartnerSpeaker;
      mode?: "reflect" | "rehearse";
    }>("couples_talk_composer");
    if (saved?.data?.input?.trim()) {
      setInput(saved.data.input);
      if (saved.data.speaker) setSpeaker(saved.data.speaker);
      if (saved.data.mode === "reflect" || saved.data.mode === "rehearse") {
        setMode(saved.data.mode);
      }
      talkDraft.markHydrated(saved.updatedAt);
    } else {
      talkDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setNames(getPersonalNames());
    const unsub = subscribePersonalNames(setNames);
    const unsubAudio = audioSanctuary.subscribe((prefs) => {
      setVoiceSpeed(prefs.voiceSpeed);
    });
    try {
      const saved = window.localStorage.getItem(COUPLES_TTS_KEY);
      if (saved === "false") {
        setTtsEnabled(false);
        ttsRef.current = false;
      }
    } catch {
      // ignore
    }
    return () => {
      unsub();
      unsubAudio();
      abortRef.current?.abort();
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      if (pendingRef.current) {
        void fetch(
          `/api/couples/talk?sessionId=${encodeURIComponent(pendingRef.current.session.id)}`,
          { method: "DELETE" }
        );
      }
      audioSanctuary.setRecordingActive(false);
      audioSanctuary.stopSpeaking();
    };
  }, []);

  const loadState = useCallback(async (sessionId?: string | null) => {
    try {
      const spaceId = getActiveCouplesSpaceId();
      const params = new URLSearchParams();
      if (sessionId) params.set("sessionId", sessionId);
      if (spaceId) params.set("spaceId", spaceId);
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/couples/talk${qs}`, { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      setSessions(d.sessions || []);
      if (sessionId) {
        setActiveSessionId(d.activeSessionId || null);
        setMessages(d.messages || []);
      }
      if (d.ollama) {
        setOllamaReady(Boolean(d.ollama.reachable && d.ollama.modelInstalled));
        if (d.ollama.model) setOllamaModel(d.ollama.model);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (webMode) return;
    void loadState();
    audioSanctuary.warmup();
    const unsubSpace = subscribeActiveCouplesSpaceId(() => {
      setActiveSessionId(null);
      setMessages([]);
      void loadState();
    });
    return unsubSpace;
  }, [webMode, loadState]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [input]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setShowJump(false);
  }, []);

  useEffect(() => {
    if (isNearBottomRef.current) scrollToBottom(streaming ? "auto" : "smooth");
  }, [messages, thinking, streaming, scrollToBottom]);

  const labels = formatPartnerLabels(names);

  if (webMode) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto -mx-3 px-4 sm:-mx-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-8 text-center">
          <div className="mx-auto flex h-16 w-20 items-center justify-center rounded-3xl border border-[var(--border-subtle)] bg-white/[0.03]">
            <OurselvesVennMark />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl text-zinc-50">Couples Talk</h1>
            <p className="text-sm text-zinc-400 max-w-lg mx-auto leading-relaxed">
              A calm, neutral offline facilitator for {labels.pairTitle} powered locally on your
              Mac via Ollama &amp; whisper.cpp. Nothing you share ever touches the cloud.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href="https://github.com/tehjawn/lovemyself/releases/latest/download/LoveMyself-macOS.dmg"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition"
            >
              <Download className="h-3.5 w-3.5" /> Download Mac App (.dmg)
            </a>
            <a
              href="https://github.com/tehjawn/lovemyself"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-5 py-2.5 text-xs text-zinc-200 hover:bg-white/[0.05] transition"
            >
              Run locally on GitHub <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  const toggleTts = () => {
    const next = !ttsEnabled;
    setTtsEnabled(next);
    ttsRef.current = next;
    try {
      window.localStorage.setItem(COUPLES_TTS_KEY, String(next));
    } catch {
      // ignore
    }
    if (!next) audioSanctuary.stopSpeaking();
    sfx.tick(next ? 600 : 420);
  };

  const startRecording = async () => {
    if (isRecording || transcribing || thinking || streaming) return;
    setError(null);
    try {
      audioSanctuary.setRecordingActive(true);
      sfx.tick(560);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      cancelledRef.current = false;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        const wasCancelled = cancelledRef.current;
        const chunks = [...audioChunksRef.current];
        audioChunksRef.current = [];
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        audioSanctuary.setRecordingActive(false);
        setIsRecording(false);
        if (wasCancelled || chunks.length === 0) return;

        setTranscribing(true);
        try {
          const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
          const fd = new FormData();
          fd.append("audio", blob, "couples-voice.webm");
          const res = await fetch("/api/stt", { method: "POST", body: fd });
          const d = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(d.error || "Transcription unavailable");
          if (d.transcript?.trim()) {
            setInput((prev) =>
              prev.trim() ? `${prev.trim()} ${d.transcript.trim()}` : d.transcript.trim()
            );
            sfx.chime();
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not transcribe");
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = rec;
      rec.start(250);
      setIsRecording(true);
    } catch {
      audioSanctuary.setRecordingActive(false);
      setError("Could not access microphone.");
    }
  };

  const stopRecording = (cancel = false) => {
    cancelledRef.current = cancel;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
  };

  const sendMessage = async (
    textOverride?: string,
    modeOverride?: "reflect" | "rehearse"
  ) => {
    const text = (textOverride ?? input).trim();
    if (!text || thinking || streaming || isRecording || transcribing) return;

    const activeMode = modeOverride ?? mode;
    if (modeOverride && modeOverride !== mode) setMode(modeOverride);

    audioSanctuary.stopSpeaking();
    setError(null);
    setInput("");
    talkDraft.clearNow();
    sfx.tick(560);

    const tmpUser = `cu-${Date.now()}`;
    const tmpAsst = `ca-${Date.now()}`;
    const sentMs = Date.now();
    isNearBottomRef.current = true;

    setMessages((prev) => [
      ...prev,
      {
        id: tmpUser,
        sessionId: activeSessionId || "pending",
        role: "user",
        speaker,
        content: text,
        createdAt: new Date().toISOString(),
      },
    ]);
    setThinking(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const speechRunId = ttsRef.current
      ? audioSanctuary.beginStreamSpeech({ holdUntilReleased: true })
      : null;
    let speechBuf = "";
    let started = false;
    let preReveal = "";
    let resolvedSessionId = activeSessionId;

    const reveal = (initial: string) => {
      started = true;
      setThinking(false);
      setStreaming(true);
      setMessages((prev) => [
        ...prev,
        {
          id: tmpAsst,
          sessionId: resolvedSessionId || "pending",
          role: "assistant",
          speaker: "together",
          content: initial,
          createdAt: new Date().toISOString(),
        },
      ]);
      if (speechRunId !== null && ttsRef.current) {
        audioSanctuary.releaseStreamSpeech(speechRunId, 480);
      }
    };

    try {
      const res = await fetch("/api/couples/talk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          sessionId: activeSessionId,
          spaceId: getActiveCouplesSpaceId(),
          message: text,
          speaker,
          mode: activeMode,
          includeContext,
        }),
      });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Could not reach local Ollama.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          let ev: {
            type: string;
            sessionId?: string;
            text?: string;
            assistantMessageId?: string;
            sessions?: CouplesTalkSession[];
            error?: string;
          };
          try {
            ev = JSON.parse(line);
          } catch {
            continue;
          }
          if (ev.type === "meta" && ev.sessionId) {
            resolvedSessionId = ev.sessionId;
            setActiveSessionId(ev.sessionId);
          } else if (ev.type === "delta" && ev.text) {
            if (speechRunId !== null && ttsRef.current) {
              speechBuf += ev.text;
              const { sentences, rest } = popReadySentences(speechBuf);
              speechBuf = rest;
              for (const s of sentences) {
                audioSanctuary.enqueueSentence(s, speechRunId, { force: true });
              }
            }
            if (!started) {
              preReveal += ev.text;
              const elapsed = Date.now() - sentMs;
              if (elapsed < MIN_THINK_MS) {
                await new Promise((r) => setTimeout(r, MIN_THINK_MS - elapsed));
                if (controller.signal.aborted) break;
              }
              reveal(preReveal);
              preReveal = "";
            } else {
              const chunk = ev.text;
              setMessages((prev) =>
                prev.map((m) => (m.id === tmpAsst ? { ...m, content: m.content + chunk } : m))
              );
            }
          } else if (ev.type === "done") {
            if (!started && preReveal) reveal(preReveal);
            if (ev.sessions) setSessions(ev.sessions);
            if (ev.assistantMessageId) {
              setMessages((prev) =>
                prev.map((m) => (m.id === tmpAsst ? { ...m, id: ev.assistantMessageId! } : m))
              );
            }
          } else if (ev.type === "error") {
            throw new Error(ev.error || "Interrupted");
          }
        }
      }

      if (speechRunId !== null && ttsRef.current && speechBuf.trim() && !controller.signal.aborted) {
        audioSanctuary.enqueueSentence(speechBuf.trim(), speechRunId, { force: true });
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        if (!started) {
          setMessages((prev) => prev.filter((m) => m.id !== tmpUser));
          setInput(text);
        }
        const msg = err instanceof Error ? err.message : "Could not send message";
        setError(!started ? `${msg} Your draft is safely kept below.` : msg);
      }
    } finally {
      abortRef.current = null;
      setThinking(false);
      setStreaming(false);
    }
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const index = sessions.findIndex((s) => s.id === id);
    if (index === -1) return;
    const target = sessions[index];
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingRef.current) {
      void fetch(
        `/api/couples/talk?sessionId=${encodeURIComponent(pendingRef.current.session.id)}`,
        { method: "DELETE" }
      );
    }
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      setActiveSessionId(null);
      setMessages([]);
    }
    const nextPending = { session: target, index };
    pendingRef.current = nextPending;
    setPendingDelete(nextPending);
    deleteTimerRef.current = setTimeout(() => {
      if (pendingRef.current?.session.id === target.id) {
        void fetch(`/api/couples/talk?sessionId=${encodeURIComponent(target.id)}`, {
          method: "DELETE",
        });
        pendingRef.current = null;
        setPendingDelete(null);
      }
    }, 5000);
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col w-full max-w-3xl mx-auto">
      {/* Anchored Top Header */}
      <div className="shrink-0 pt-3 sm:pt-5 pb-3 border-b border-[var(--border-subtle)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode("reflect")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition cursor-pointer ${
                mode === "reflect" ? "bg-zinc-100 text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              <MessageCircleHeart className="h-3.5 w-3.5" />
              Together
            </button>
            <button
              type="button"
              onClick={() => setMode("rehearse")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition cursor-pointer ${
                mode === "rehearse" ? "bg-zinc-100 text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Rehearse
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <div
              className={`inline-flex items-center rounded-full border transition ${
                ttsEnabled
                  ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400"
              }`}
            >
              <button
                type="button"
                onClick={toggleTts}
                className="inline-flex items-center gap-1.5 rounded-l-full px-3 py-1.5 text-xs transition cursor-pointer"
              >
                {ttsEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">Voice {ttsEnabled ? "on" : "off"}</span>
              </button>
              {ttsEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    const next = audioSanctuary.cycleVoiceSpeed();
                    sfx.tick(480 + Math.round((next - 0.5) * 140));
                  }}
                  title="Tap to adjust voice speaking pace (0.5x - 2x)"
                  aria-label={`Voice speaking pace ${formatVoiceSpeed(voiceSpeed)} (click to change)`}
                  className="border-l border-emerald-400/25 rounded-r-full pl-2 pr-2.5 py-1.5 font-mono text-[11px] text-emerald-200/90 hover:text-emerald-50 hover:bg-emerald-400/10 transition cursor-pointer"
                >
                  {formatVoiceSpeed(voiceSpeed)}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIncludeContext((v) => !v)}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs border transition cursor-pointer ${
                includeContext
                  ? "border-amber-400/30 bg-amber-500/10 text-amber-200"
                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Our context {includeContext ? "on" : "off"}
            </button>

            {sessions.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Past ({sessions.length})</span>
              </button>
            )}

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setActiveSessionId(null);
                  setMessages([]);
                  audioSanctuary.stopSpeaking();
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </button>
            )}
          </div>
        </div>

        {showHistory && sessions.length > 0 && (
          <div className="mirror-card rounded-2xl p-2.5 space-y-1 max-h-48 overflow-y-auto">
            {sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => {
                  setShowHistory(false);
                  void loadState(s.id);
                }}
                role="button"
                tabIndex={0}
                className="group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs text-zinc-300 hover:bg-white/[0.04] cursor-pointer"
              >
                <span className="truncate">{s.title}</span>
                <button
                  type="button"
                  onClick={(e) => deleteSession(s.id, e)}
                  className="p-1 text-zinc-500 hover:text-rose-300 cursor-pointer"
                  aria-label="Delete talk"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {ollamaReady === false && (
          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>Local Ollama ({ollamaModel}) is paused. Start Ollama to chat privately.</span>
            <Link href="/vault" className="underline">
              Settings
            </Link>
          </div>
        )}
      </div>

      {/* Scrollable Thread */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={scrollRef}
          onScroll={() => {
            const el = scrollRef.current;
            if (!el) return;
            const near = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
            isNearBottomRef.current = near;
            setShowJump(!near && messages.length > 0);
          }}
          className="flex-1 min-h-0 overflow-y-auto -mx-3 px-4 sm:-mx-4 sm:px-6 py-6"
        >
          {messages.length === 0 && !thinking ? (
            <div className="min-h-full flex flex-col items-center justify-center text-center space-y-6 py-4">
              <OurselvesVennMark />
              <div className="space-y-1.5 max-w-md mx-auto">
                <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
                  A calm table for {labels.pairTitle}
                </h1>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Take turns sharing using the speaker pill below - neutral, kind guidance that
                  stays on the side of your relationship.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-xl">
                {STARTERS.map((st) => (
                  <button
                    key={st.label}
                    type="button"
                    onClick={() => void sendMessage(st.prompt, st.mode)}
                    className="rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-4 py-2 text-xs text-zinc-300 hover:text-zinc-50 transition cursor-pointer"
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6 pb-4">
              {messages.map((m) => (
                <CouplesTalkMessageRow
                  key={m.id}
                  m={m}
                  names={names}
                  streaming={streaming}
                  isCopied={copiedId === m.id}
                  onCopy={handleCopyMessage}
                />
              ))}

              {thinking && (
                <div className="flex items-center gap-3 text-xs text-zinc-400 py-2">
                  <span className="relative flex h-6 w-6 items-center justify-center shrink-0">
                    <motion.span
                      aria-hidden
                      animate={{ scale: [0.92, 1.24, 0.92], opacity: [0.45, 0.9, 0.45] }}
                      transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                      style={{
                        background:
                          "radial-gradient(circle, rgba(153,167,141,0.44) 0%, rgba(153,167,141,0.15) 46%, rgba(153,167,141,0) 72%)",
                      }}
                      className="pointer-events-none absolute -inset-3 rounded-full"
                    />
                    <span className="relative h-2.5 w-2.5 rounded-full bg-emerald-300/90" />
                  </span>
                  <span>Listening to both sides...</span>
                </div>
              )}
            </div>
          )}
        </div>

        <AnimatePresence>
          {showJump && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={() => scrollToBottom("smooth")}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs text-zinc-200 shadow-lg cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" /> Jump to latest
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Anchored Composer with Speaker Pill */}
      <div className="shrink-0 pt-2 pb-4 sm:pb-6 space-y-2.5 border-t border-[var(--border-subtle)]/60">
        {error && (
          <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2 text-xs text-rose-200 flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <PartnerSpeakerPill
            value={speaker}
            onChange={setSpeaker}
            names={names}
            layoutPrefix="couples-talk-speaker"
            prefixLabel="Speaking"
          />
          {talkDraft.restoredAt && input.trim() && (
            <DraftRestoredPill
              restoredAt={talkDraft.restoredAt}
              label="Draft restored"
              onDiscard={() => {
                setInput("");
                talkDraft.clearNow();
                sfx.tick(440);
              }}
            />
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="mirror-card composer-shell rounded-3xl p-2.5 pl-5"
        >
          {isRecording ? (
            <div className="flex items-center justify-between py-1.5 pr-1">
              <span className="text-sm text-zinc-100">Listening to {speakerDisplayName(speaker, names)}...</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stopRecording(true)}
                  className="rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => stopRecording(false)}
                  className="rounded-full bg-zinc-100 text-zinc-950 px-3.5 py-1.5 text-xs font-medium cursor-pointer"
                >
                  Done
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
                  if (isChatSubmitKey(e)) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  transcribing
                    ? "Transcribing softly..."
                    : `Share as ${speakerDisplayName(speaker, names)}...`
                }
                disabled={thinking || streaming || transcribing}
                className="composer-field flex-1 resize-none bg-transparent py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none max-h-[150px] leading-relaxed"
              />
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={thinking || streaming || transcribing}
                aria-label="Speak"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08] cursor-pointer shrink-0"
              >
                {transcribing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
              {thinking || streaming ? (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    audioSanctuary.stopSpeaking();
                    setThinking(false);
                    setStreaming(false);
                  }}
                  aria-label="Stop"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.08] text-zinc-100 cursor-pointer shrink-0"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() || transcribing}
                  aria-label="Send"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 hover:bg-white transition cursor-pointer disabled:opacity-35 shrink-0"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </form>
      </div>

      <UndoToast
        open={Boolean(pendingDelete)}
        message={pendingDelete ? `Removed "${pendingDelete.session.title}"` : ""}
        onUndo={() => {
          if (!pendingRef.current) return;
          if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
          const { session, index } = pendingRef.current;
          pendingRef.current = null;
          setPendingDelete(null);
          setSessions((prev) => {
            const copy = [...prev];
            copy.splice(Math.min(index, copy.length), 0, session);
            return copy;
          });
        }}
        onDismiss={() => {
          if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
          if (pendingRef.current) {
            void fetch(
              `/api/couples/talk?sessionId=${encodeURIComponent(pendingRef.current.session.id)}`,
              { method: "DELETE" }
            );
            pendingRef.current = null;
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
