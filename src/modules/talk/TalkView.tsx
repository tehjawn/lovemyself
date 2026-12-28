"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_PEACE, EASE_SILK, TRANSITION_BACKDROP, TRANSITION_CARD } from "@/lib/motion";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Feather,
  Flower2,
  HeartHandshake,
  History,
  Loader2,
  MessageCircleHeart,
  Mic,
  MoreHorizontal,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Phone,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { GlossaryRichText } from "@/components/GlossaryRichText";
import { SpeakButton } from "@/components/SpeakButton";
import { TermTooltip } from "@/components/TermTooltip";
import { UndoToast } from "@/components/UndoToast";
import {
  WIN_STICKERS,
  WinSticker,
  type WinStickerId,
} from "@/components/WinStickers";
import {
  audioSanctuary,
  DEFAULT_VOICE_SPEED,
  formatVoiceSpeed,
} from "@/lib/audioController";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { handleFormModEnter, isChatSubmitKey } from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import { popDisplaySegments, popReadySentences } from "@/lib/textStream";
import { showCalmToast } from "@/lib/toastStore";
import { isWebMode } from "@/lib/webStore";
import type { SoftSpotRecord } from "@/types/mirror";

type TalkMode = "reflect" | "roleplay";

interface TalkSession {
  id: string;
  title: string;
  mode: TalkMode;
  includeContext: boolean;
  icon?: string;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

const VALID_WIN_STICKER_IDS = new Set<string>(WIN_STICKERS.map((s) => s.id));

function asStickerId(raw?: string | null): WinStickerId | null {
  if (!raw || !VALID_WIN_STICKER_IDS.has(raw)) return null;
  return raw as WinStickerId;
}

interface TalkMessage {
  id: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  /** Transient sentence/thought segments revealed softly during active streaming */
  segments?: string[];
}

interface QueuedTalkMessage {
  id: string;
  text: string;
}

interface TalkTurnSignals {
  engine: "laya" | "heuristic";
  intent: "listen" | "roleplay" | "coaching" | "grounding" | "hold_space";
  floodingScore: number;
  isFlooded: boolean;
  crisis: boolean;
  spaceBoundaryActive?: boolean;
  boundaryPressure?: boolean;
  criticRewritten?: boolean;
  suggestAction: "win" | "pattern" | "epiphany" | null;
  latencyMs: number;
  contextSelectedCount?: number;
  contextTotalCount?: number;
}

interface LayaStatusInfo {
  installed: boolean;
  ready: boolean;
  warming: boolean;
  model: string;
  loadMs: number | null;
}

const TALK_TTS_KEY = "mirror_talk_tts_enabled_v1";
const TALK_HISTORY_PANE_KEY = "mirror_talk_history_pane_v1";
const MIN_THINK_PAUSE_MS = 680;

const THINK_PHRASES = [
  "Taking that in...",
  "Sitting with that for a moment...",
  "Finding gentle words...",
];

const UNIVERSAL_STARTERS: { label: string; prompt: string }[] = [
  {
    label: "Something from today is still sitting with me",
    prompt:
      "Something happened today that's still sitting with me and I want to untangle it.",
  },
  {
    label: "Help me figure out what I actually want to say",
    prompt:
      "I have something important to bring up with someone, and I want help finding calm, honest words.",
  },
  {
    label: "Practice a tough conversation",
    prompt:
      "I'd like to rehearse a tricky conversation before I have it. Can we practice it together?",
  },
];

function formatRelativeTalkDate(iso: string): string {
  try {
    const then = new Date(iso);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
    const diffDays = Math.round((startToday - startThen) / 86_400_000);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    return then.toLocaleDateString(undefined, {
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

const TalkMessageRow = React.memo(function TalkMessageRow({
  msg,
  isActivelyStreaming,
  isSpeakingThis,
  isCopied,
  onCopy,
}: {
  msg: TalkMessage;
  isActivelyStreaming: boolean;
  isSpeakingThis: boolean;
  isCopied: boolean;
  onCopy: (msg: TalkMessage) => void;
}) {
  const isUser = msg.role === "user";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_CARD}
      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
    >
      {isUser ? (
        <div className="max-w-[85%] sm:max-w-[74%] space-y-1">
          <div className="rounded-3xl rounded-br-md border border-[var(--border-subtle)] bg-white/[0.065] px-5 py-3.5 text-sm sm:text-[0.95rem] text-zinc-100 leading-relaxed whitespace-pre-wrap">
            {msg.content}
          </div>
          <div className="text-right pr-2 text-[11px] text-zinc-500">
            {formatMessageTime(msg.createdAt)}
          </div>
        </div>
      ) : (
        <div className="group max-w-[94%] sm:max-w-[86%] space-y-2.5">
          {/* Subtle calm presence label */}
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span
              className={`h-2 w-2 rounded-full ${
                isActivelyStreaming || isSpeakingThis
                  ? "bg-emerald-400 mirror-breathe"
                  : "bg-emerald-400/55"
              }`}
            />
            <span>LoveMyself</span>
            {!isActivelyStreaming && (
              <span className="text-zinc-600">· {formatMessageTime(msg.createdAt)}</span>
            )}
          </div>

          <div className="text-base text-zinc-100 leading-[1.72] whitespace-pre-wrap font-serif-soft">
            {isActivelyStreaming ? (
              msg.segments && msg.segments.length > 0 ? (
                msg.segments.map((seg, segIdx) => (
                  <motion.span
                    key={segIdx}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.44, ease: EASE_PEACE }}
                  >
                    {seg}
                  </motion.span>
                ))
              ) : (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.4, ease: EASE_PEACE }}
                >
                  {msg.content}
                </motion.span>
              )
            ) : (
              <GlossaryRichText text={msg.content} />
            )}
          </div>

          {/* Quiet breathing continuation dots underneath while more sentences arrive */}
          {isActivelyStreaming && (
            <div
              className="flex items-center gap-1.5 pt-0.5"
              aria-label="Writing more"
            >
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  animate={{ opacity: [0.2, 0.72, 0.2] }}
                  transition={{
                    duration: 1.85,
                    repeat: Infinity,
                    delay: i * 0.26,
                    ease: "easeInOut",
                  }}
                  className="h-1.5 w-1.5 rounded-full bg-emerald-300/75"
                />
              ))}
            </div>
          )}

          {/* Subtle Gemini/Claude-style action row */}
          {!isActivelyStreaming && msg.content && (
            <div className="flex items-center gap-1 pt-0.5 opacity-70 group-hover:opacity-100 transition">
              <SpeakButton
                text={msg.content}
                speechKey={`talk-msg-${msg.id}`}
                variant="subtle"
                title="Listen softly"
              />

              <button
                type="button"
                onClick={() => onCopy(msg)}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
                title="Copy message"
              >
                {isCopied ? (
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
});

export function TalkView() {
  const webMode = isWebMode();

  const [sessions, setSessions] = useState<TalkSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TalkMessage[]>([]);
  const [softSpots, setSoftSpots] = useState<SoftSpotRecord[]>([]);
  const [ollamaReady, setOllamaReady] = useState<boolean | null>(null);
  const [ollamaModel, setOllamaModel] = useState<string>("qwen2.5:14b");
  const [layaInfo, setLayaInfo] = useState<LayaStatusInfo | null>(null);
  const [turnSignals, setTurnSignals] = useState<TalkTurnSignals | null>(null);
  const [crisisDismissed, setCrisisDismissed] = useState(false);
  const [whisperReady, setWhisperReady] = useState<boolean>(true);

  const [includeContext, setIncludeContext] = useState(true);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [voiceSpeed, setVoiceSpeed] = useState(DEFAULT_VOICE_SPEED);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [audioSpeaking, setAudioSpeaking] = useState(false);

  const [input, setInput] = useState("");
  const [queuedMessages, setQueuedMessages] = useState<QueuedTalkMessage[]>([]);
  const [thinking, setThinking] = useState(false);
  const [thinkPhraseIdx, setThinkPhraseIdx] = useState(0);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Desktop right-side Past Talks pane (open by default on desktop when past talks exist)
  const [desktopHistoryOpen, setDesktopHistoryOpen] = useState(true);
  // Mobile/narrow slide-over drawer
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Talk rename, Small Wins icon picker, archive, and floating 3-dot menu states
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [headerEditing, setHeaderEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editIcon, setEditIcon] = useState<WinStickerId | "">("");
  const [savingSessionMeta, setSavingSessionMeta] = useState(false);
  const [showArchivedTalks, setShowArchivedTalks] = useState(false);
  const [sessionMenu, setSessionMenu] = useState<{
    sessionId: string;
    top: number;
    left: number;
    confirmDelete: boolean;
    source: "header" | "sidebar";
  } | null>(null);
  const sessionMenuRef = useRef<HTMLDivElement | null>(null);

  // Close floating 3-dot session menu on outside click, Escape, or resize
  useEffect(() => {
    if (!sessionMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        sessionMenuRef.current &&
        !sessionMenuRef.current.contains(e.target as Node)
      ) {
        setSessionMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSessionMenu(null);
    };
    const onResize = () => setSessionMenu(null);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [sessionMenu]);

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

  // Quick inline save to Small Wins, Patterns, or Epiphanies + compact Save menu
  const [quickSaveType, setQuickSaveType] = useState<
    "win" | "softspot" | "epiphany" | null
  >(null);
  const [quickSaveText, setQuickSaveText] = useState("");
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const saveMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!saveMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        saveMenuRef.current &&
        !saveMenuRef.current.contains(e.target as Node)
      ) {
        setSaveMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSaveMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [saveMenuOpen]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const ttsEnabledRef = useRef(true);
  const activeSessionIdRef = useRef<string | null>(null);
  const isBusyRef = useRef(false);
  const wasStoppedRef = useRef(false);
  const queuedMessagesRef = useRef<QueuedTalkMessage[]>([]);
  const queueDrainTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const talkDraft = useAutoDraft(
    "talk_composer",
    { input, quickSaveType, quickSaveText },
    {
      isEmpty: (d) => !d.input.trim() && !d.quickSaveText.trim(),
    }
  );

  // Restore any unsaved Talk draft cleanly on mount
  useEffect(() => {
    const saved = readDraft<{
      input?: string;
      quickSaveType?: "win" | "softspot" | "epiphany" | null;
      quickSaveText?: string;
    }>("talk_composer");
    if (saved?.data) {
      const hasContent = Boolean(saved.data.input?.trim() || saved.data.quickSaveText?.trim());
      if (saved.data.input) setInput(saved.data.input);
      if (saved.data.quickSaveText) {
        setQuickSaveText(saved.data.quickSaveText);
        if (
          saved.data.quickSaveType === "win" ||
          saved.data.quickSaveType === "softspot" ||
          saved.data.quickSaveType === "epiphany"
        ) {
          setQuickSaveType(saved.data.quickSaveType);
        }
      }
      talkDraft.markHydrated(hasContent ? saved.updatedAt : null);
    } else {
      talkDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep TTS & desktop history pane preferences hydrated from localStorage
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
      const savedPane = window.localStorage.getItem(TALK_HISTORY_PANE_KEY);
      if (savedPane === "closed") {
        setDesktopHistoryOpen(false);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    ttsEnabledRef.current = ttsEnabled;
  }, [ttsEnabled]);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    queuedMessagesRef.current = queuedMessages;
  }, [queuedMessages]);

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
      if (queueDrainTimerRef.current) clearTimeout(queueDrainTimerRef.current);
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
          setIncludeContext(found.includeContext);
        }
      }
      if (data.ollama) {
        setOllamaReady(Boolean(data.ollama.reachable && data.ollama.modelInstalled));
        if (data.ollama.model) setOllamaModel(data.ollama.model);
      }
      if (data.laya) {
        setLayaInfo(data.laya);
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
      <div className="flex-1 min-h-0 overflow-y-auto -mx-3 px-4 sm:-mx-4 sm:px-6 py-3 sm:py-6">
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-3xl mx-auto space-y-5 sm:space-y-8"
        >
          <div className="text-center space-y-3 sm:space-y-4">
            <div className="mx-auto flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
              <MessageCircleHeart className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div className="space-y-1.5 sm:space-y-2">
              <h1 className="hidden sm:block text-3xl text-zinc-50">Talk</h1>
              <p className="text-sm text-zinc-400 max-w-lg mx-auto leading-relaxed">
                A quiet, private conversation space powered 100% locally on your Mac via Ollama,
                with offline voice input (whisper.cpp) and warm voice replies (Kokoro-82M).
                Nothing you share ever leaves your device.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-1">
              <Link
                href="/practice"
                onClick={() => sfx.tick(540)}
                className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 sm:px-5 py-2.5 text-xs font-medium transition"
              >
                Practice Scenarios instead <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <a
                href="https://github.com/tehjawn/lovemyself/releases/latest/download/LoveMyself-macOS.dmg"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-4 sm:px-5 py-2.5 text-xs font-medium text-zinc-100 transition"
              >
                <Download className="h-3.5 w-3.5" /> Mac App (.dmg)
              </a>
              <a
                href="https://github.com/tehjawn/lovemyself#run-fully-offline-on-apple-silicon-mac-full-local-ai-stack"
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-4 py-2.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] transition"
              >
                GitHub <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Calm Preview Card */}
          <div className="mirror-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 opacity-90">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-2 text-zinc-300 font-medium">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                Private reflection &amp; rehearsal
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
    wasStoppedRef.current = true;
    if (queueDrainTimerRef.current) {
      clearTimeout(queueDrainTimerRef.current);
      queueDrainTimerRef.current = null;
    }
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    audioSanctuary.stopSpeaking();
    setSpeakingMessageId(null);
    isBusyRef.current = false;
    setThinking(false);
    setStreaming(false);
    sfx.tick(420);
  };

  // ==================== QUEUE HELPERS ====================
  const enqueueMessage = (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned) return;
    const item: QueuedTalkMessage = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: cleaned,
    };
    const next = [...queuedMessagesRef.current, item];
    queuedMessagesRef.current = next;
    setQueuedMessages(next);
    sfx.tick(500);
  };

  const removeQueuedMessage = (id: string) => {
    const next = queuedMessagesRef.current.filter((m) => m.id !== id);
    queuedMessagesRef.current = next;
    setQueuedMessages(next);
    sfx.tick(420);
  };

  const editQueuedMessage = (item: QueuedTalkMessage) => {
    const next = queuedMessagesRef.current.filter((m) => m.id !== item.id);
    queuedMessagesRef.current = next;
    setQueuedMessages(next);
    setInput((prev) => (prev.trim() ? `${prev.trim()}\n${item.text}` : item.text));
    sfx.tick(520);
    setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const clearQueuedMessages = () => {
    queuedMessagesRef.current = [];
    setQueuedMessages([]);
    sfx.tick(400);
  };

  // ==================== LOCAL STREAMING SEND (SENTENCE-BY-SENTENCE REVEAL) ====================
  const sendMessage = async (
    textOverride?: string,
    sessionIdOverride?: string | null
  ) => {
    const text = (textOverride ?? input).trim();
    if (!text || isRecording || transcribing) return;

    // If a response is already in flight, queue this message instead of blocking the user
    if (isBusyRef.current) {
      enqueueMessage(text);
      if (textOverride === undefined) {
        setInput("");
        talkDraft.clearNow();
      }
      setTimeout(() => textareaRef.current?.focus(), 20);
      return;
    }

    if (queueDrainTimerRef.current) {
      clearTimeout(queueDrainTimerRef.current);
      queueDrainTimerRef.current = null;
    }

    isBusyRef.current = true;
    wasStoppedRef.current = false;
    audioSanctuary.stopSpeaking();
    setSpeakingMessageId(null);
    setError(null);
    if (textOverride === undefined) {
      setInput("");
      talkDraft.clearNow();
    }
    setQuickSaveType(null);
    setCrisisDismissed(false);
    sfx.tick(560);

    const effectiveSessionId =
      sessionIdOverride !== undefined ? sessionIdOverride : activeSessionIdRef.current;

    const tempUserId = `tmp-u-${Date.now()}`;
    const tempAssistantId = `tmp-a-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const sentAtMs = Date.now();

    isNearBottomRef.current = true;
    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        sessionId: effectiveSessionId || "pending",
        role: "user",
        content: text,
        createdAt: nowIso,
      },
    ]);
    setThinking(true);

    const controller = new AbortController();
    streamAbortRef.current = controller;

    // Prepare sentence-level streaming TTS if voice reply is ON.
    // Sentences are only queued for TTS once they are revealed on screen, so
    // reading and listening stay calmly in sync.
    const speechRunId = ttsEnabledRef.current
      ? audioSanctuary.beginStreamSpeech({ holdUntilReleased: true })
      : null;
    let speechBuffer = "";

    let startedAssistant = false;
    let displayBuffer = "";
    let lastRevealAtMs = sentAtMs;
    let resolvedSessionId = effectiveSessionId;
    let hadError = false;

    const enqueueSpeechForRevealedText = (revealedText: string) => {
      if (speechRunId === null || !ttsEnabledRef.current) return;
      speechBuffer += revealedText;
      const { sentences, rest } = popReadySentences(speechBuffer);
      speechBuffer = rest;
      for (const s of sentences) {
        audioSanctuary.enqueueSentence(s, speechRunId, { force: true });
      }
    };

    const appendVisibleSegments = (newSegments: string[]) => {
      const nonEmpty = newSegments.filter((s) => s.length > 0);
      if (nonEmpty.length === 0) return;
      const joined = nonEmpty.join("");

      if (!startedAssistant) {
        startedAssistant = true;
        setThinking(false);
        setStreaming(true);
        setMessages((prev) => [
          ...prev,
          {
            id: tempAssistantId,
            sessionId: resolvedSessionId || "pending",
            role: "assistant",
            content: joined,
            segments: nonEmpty,
            createdAt: new Date().toISOString(),
          },
        ]);
        enqueueSpeechForRevealedText(joined);
        if (speechRunId !== null && ttsEnabledRef.current) {
          setSpeakingMessageId(tempAssistantId);
          audioSanctuary.releaseStreamSpeech(speechRunId, 420);
        }
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId
              ? {
                  ...m,
                  content: m.content + joined,
                  segments: [...(m.segments ?? [m.content]), ...nonEmpty],
                }
              : m
          )
        );
        enqueueSpeechForRevealedText(joined);
      }
    };

    try {
      const res = await fetch("/api/talk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          sessionId: effectiveSessionId,
          message: text,
          mode: "reflect",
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
            signals?: TalkTurnSignals;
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
            activeSessionIdRef.current = ev.sessionId;
            setActiveSessionId(ev.sessionId);
          } else if (ev.type === "signals" && ev.signals) {
            setTurnSignals(ev.signals);
            if (ev.signals.engine === "laya") {
              setLayaInfo((prev) =>
                prev
                  ? { ...prev, ready: true, warming: false }
                  : {
                      installed: true,
                      ready: true,
                      warming: false,
                      model: "aac6fef/laya-mlx",
                      loadMs: null,
                    }
              );
            }
          } else if (ev.type === "delta" && ev.text) {
            displayBuffer += ev.text;
            const allowClauseFallback = Date.now() - lastRevealAtMs >= 2400;
            const { segments, rest } = popDisplaySegments(displayBuffer, {
              allowClauseFallback,
            });

            if (segments.length > 0) {
              displayBuffer = rest;
              if (!startedAssistant) {
                const elapsed = Date.now() - sentAtMs;
                if (elapsed < MIN_THINK_PAUSE_MS) {
                  await new Promise((r) =>
                    setTimeout(r, Math.max(0, MIN_THINK_PAUSE_MS - elapsed))
                  );
                  if (controller.signal.aborted) break;
                }
              }
              lastRevealAtMs = Date.now();
              appendVisibleSegments(segments);
            }
          } else if (ev.type === "done") {
            if (displayBuffer.length > 0) {
              appendVisibleSegments([displayBuffer]);
              displayBuffer = "";
            }
            if (ev.sessions) setSessions(ev.sessions);
            if (ev.assistantMessageId) {
              const finalId = ev.assistantMessageId;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...m, id: finalId, segments: undefined }
                    : m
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

      // Flush any trailing display buffer when stream closes normally
      if (displayBuffer.length > 0 && !controller.signal.aborted) {
        appendVisibleSegments([displayBuffer]);
        displayBuffer = "";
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
        hadError = true;
        if (!startedAssistant) {
          // Server was unreachable before replying - restore user's text safely in composer
          setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
          if (textOverride === undefined) {
            setInput(text);
          }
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
      isBusyRef.current = false;
      setThinking(false);
      setStreaming(false);

      // Automatically send the next queued message after a brief, calm pause
      if (
        !wasStoppedRef.current &&
        !hadError &&
        queuedMessagesRef.current.length > 0
      ) {
        const [nextUp, ...remaining] = queuedMessagesRef.current;
        queuedMessagesRef.current = remaining;
        setQueuedMessages(remaining);
        const nextSessionId = resolvedSessionId;
        queueDrainTimerRef.current = setTimeout(() => {
          queueDrainTimerRef.current = null;
          void sendMessage(nextUp.text, nextSessionId);
        }, 340);
      }
    }
  };

  const toggleDesktopHistory = () => {
    const next = !desktopHistoryOpen;
    setDesktopHistoryOpen(next);
    try {
      window.localStorage.setItem(TALK_HISTORY_PANE_KEY, next ? "open" : "closed");
    } catch {
      // ignore
    }
    sfx.tick(next ? 540 : 450);
  };

  const startNewTalk = () => {
    wasStoppedRef.current = true;
    if (queueDrainTimerRef.current) {
      clearTimeout(queueDrainTimerRef.current);
      queueDrainTimerRef.current = null;
    }
    streamAbortRef.current?.abort();
    isBusyRef.current = false;
    activeSessionIdRef.current = null;
    queuedMessagesRef.current = [];
    setQueuedMessages([]);
    setActiveSessionId(null);
    setMessages([]);
    setError(null);
    setQuickSaveType(null);
    setTurnSignals(null);
    setCrisisDismissed(false);
    setHeaderEditing(false);
    setEditingSessionId(null);
    setMobileHistoryOpen(false);
    setShowJumpButton(false);
    audioSanctuary.stopSpeaking();
    setSpeakingMessageId(null);
    sfx.tick(500);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const openSession = async (session: TalkSession) => {
    wasStoppedRef.current = true;
    if (queueDrainTimerRef.current) {
      clearTimeout(queueDrainTimerRef.current);
      queueDrainTimerRef.current = null;
    }
    streamAbortRef.current?.abort();
    isBusyRef.current = false;
    queuedMessagesRef.current = [];
    setQueuedMessages([]);
    audioSanctuary.stopSpeaking();
    setSpeakingMessageId(null);
    setMobileHistoryOpen(false);
    setError(null);
    setQuickSaveType(null);
    setTurnSignals(null);
    setCrisisDismissed(false);
    setHeaderEditing(false);
    setEditingSessionId(null);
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

  const handleCopyMessage = useCallback(async (msg: TalkMessage) => {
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
  }, []);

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
        const data = (await res.json()) as { win?: { id?: string } };
        const createdId = data.win?.id ?? null;
        sfx.chime();
        setQuickSaveText("");
        setQuickSaveType(null);
        setTurnSignals((prev) =>
          prev?.suggestAction === "win" ? { ...prev, suggestAction: null } : prev
        );
        showCalmToast({
          message: "Saved to Small Wins",
          tone: "sage",
          link: { label: "View", href: "/wins" },
          undo: createdId
            ? {
                onUndo: async () => {
                  await fetch(`/api/wins/${encodeURIComponent(createdId)}`, {
                    method: "DELETE",
                  });
                },
              }
            : undefined,
        });
      }
    } else if (quickSaveType === "epiphany") {
      const res = await fetch("/api/epiphanies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ insight: cleaned, theme: "perspective" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { epiphany?: { id?: string } };
        const createdId = data.epiphany?.id ?? null;
        sfx.chime();
        setQuickSaveText("");
        setQuickSaveType(null);
        setTurnSignals((prev) =>
          prev?.suggestAction === "epiphany" ? { ...prev, suggestAction: null } : prev
        );
        showCalmToast({
          message: "Saved to Epiphanies",
          tone: "sage",
          link: { label: "View", href: "/epiphanies" },
          undo: createdId
            ? {
                onUndo: async () => {
                  await fetch(`/api/epiphanies/${encodeURIComponent(createdId)}`, {
                    method: "DELETE",
                  });
                },
              }
            : undefined,
        });
      }
    } else {
      const res = await fetch("/api/soft-spots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: cleaned, emblem: "pebble", stage: "tender" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { softSpot?: { id?: string } };
        const createdId = data.softSpot?.id ?? null;
        sfx.chime();
        setQuickSaveText("");
        setQuickSaveType(null);
        setTurnSignals((prev) =>
          prev?.suggestAction === "pattern" ? { ...prev, suggestAction: null } : prev
        );
        showCalmToast({
          message: "Saved to Patterns",
          tone: "sage",
          link: { label: "View", href: "/patterns" },
          undo: createdId
            ? {
                onUndo: async () => {
                  await fetch(`/api/soft-spots/${encodeURIComponent(createdId)}`, {
                    method: "DELETE",
                  });
                },
              }
            : undefined,
        });
      }
    }
  };

  const activeThinkPhrase = THINK_PHRASES[thinkPhraseIdx % THINK_PHRASES.length];

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );
  const activeTalks = useMemo(
    () => sessions.filter((s) => !s.archived),
    [sessions]
  );
  const archivedTalks = useMemo(
    () => sessions.filter((s) => Boolean(s.archived)),
    [sessions]
  );

  const openEditSession = (session: TalkSession, e?: React.MouseEvent) => {
    e?.stopPropagation();
    sfx.tick(520);
    setHeaderEditing(false);
    setEditingSessionId(session.id);
    setEditTitle(session.title);
    setEditIcon(asStickerId(session.icon) ?? "");
  };

  const openHeaderEdit = (session: TalkSession, e?: React.MouseEvent) => {
    e?.stopPropagation();
    sfx.tick(520);
    setEditingSessionId(null);
    setHeaderEditing(true);
    setEditTitle(session.title);
    setEditIcon(asStickerId(session.icon) ?? "");
  };

  const cancelEditSession = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingSessionId(null);
    setHeaderEditing(false);
    setEditTitle("");
    setEditIcon("");
  };

  const handleSaveSessionMeta = async (sessionId: string, e?: React.FormEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    const cleanedTitle = editTitle.trim().replace(/\s+/g, " ").slice(0, 120);
    if (!cleanedTitle || savingSessionMeta) return;
    setSavingSessionMeta(true);

    // Optimistic local update
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId ? { ...s, title: cleanedTitle, icon: editIcon } : s
      )
    );

    try {
      const res = await fetch("/api/talk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          title: cleanedTitle,
          icon: editIcon,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { sessions?: TalkSession[] };
        if (data.sessions) setSessions(data.sessions);
      }
      sfx.chime();
      setEditingSessionId(null);
      setHeaderEditing(false);
    } finally {
      setSavingSessionMeta(false);
    }
  };

  const handleToggleArchiveSession = async (
    session: TalkSession,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    const nextArchived = !session.archived;
    sfx.tick(nextArchived ? 440 : 540);

    setSessions((prev) =>
      prev.map((s) =>
        s.id === session.id ? { ...s, archived: nextArchived } : s
      )
    );

    if (nextArchived && activeSessionId === session.id) {
      setActiveSessionId(null);
      setMessages([]);
    }
    if (editingSessionId === session.id) {
      setEditingSessionId(null);
    }

    const res = await fetch("/api/talk", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: session.id, archived: nextArchived }),
    });
    if (res.ok) {
      const data = (await res.json()) as { sessions?: TalkSession[] };
      if (data.sessions) setSessions(data.sessions);
    }

    showCalmToast({
      message: nextArchived ? "Archived talk" : "Restored talk from archive",
      tone: nextArchived ? "calm" : "sage",
      undo: {
        onUndo: async () => {
          setSessions((prev) =>
            prev.map((s) =>
              s.id === session.id ? { ...s, archived: !nextArchived } : s
            )
          );
          const undoRes = await fetch("/api/talk", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: session.id, archived: !nextArchived }),
          });
          if (undoRes.ok) {
            const d = (await undoRes.json()) as { sessions?: TalkSession[] };
            if (d.sessions) setSessions(d.sessions);
          }
        },
      },
    });
  };

  const openSessionMenu = (
    sessionId: string,
    e: React.MouseEvent<HTMLButtonElement>,
    source: "header" | "sidebar" = "sidebar"
  ) => {
    e.stopPropagation();
    sfx.tick(500);
    if (sessionMenu?.sessionId === sessionId && sessionMenu?.source === source) {
      setSessionMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 192;
    const menuHeight = 168;
    const margin = 10;
    const left = Math.max(
      margin,
      Math.min(window.innerWidth - menuWidth - margin, rect.right - menuWidth)
    );
    const openUpward = rect.bottom + menuHeight + margin > window.innerHeight;
    const top = openUpward
      ? Math.max(margin, rect.top - menuHeight - 6)
      : rect.bottom + 6;
    setSessionMenu({ sessionId, top, left, confirmDelete: false, source });
  };

  const renderSessionRow = (s: TalkSession) => {
    const active = s.id === activeSessionId;
    const isEditing = editingSessionId === s.id;
    const isMenuOpen = sessionMenu?.sessionId === s.id;
    const stickerId = asStickerId(s.icon);
    const stickerMeta = stickerId
      ? WIN_STICKERS.find((w) => w.id === stickerId)
      : null;

    if (isEditing) {
      return (
        <form
          key={s.id}
          onSubmit={(e) => void handleSaveSessionMeta(s.id, e)}
          onClick={(e) => e.stopPropagation()}
          className="rounded-2xl border border-emerald-400/35 bg-white/[0.05] p-3 space-y-2.5"
        >
          <input
            type="text"
            autoFocus
            maxLength={120}
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelEditSession();
              }
            }}
            placeholder="Name this talk..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-black/20 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
          />

          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
              Icon (optional)
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setEditIcon("");
                  sfx.tick(470);
                }}
                title="No icon"
                className={`h-7 px-2 rounded-lg border text-[10px] transition cursor-pointer ${
                  editIcon === ""
                    ? "border-emerald-400/45 bg-emerald-500/14 text-emerald-200"
                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                None
              </button>
              {WIN_STICKERS.map((st) => {
                const selected = editIcon === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setEditIcon(st.id);
                      sfx.tick(520);
                    }}
                    title={st.label}
                    aria-label={`Choose ${st.label} icon`}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border transition cursor-pointer ${
                      selected
                        ? `${st.bgClass} border-emerald-400/50 scale-105`
                        : "border-transparent bg-white/[0.02] hover:bg-white/[0.06] opacity-75 hover:opacity-100"
                    }`}
                  >
                    <WinSticker id={st.id} className="h-5 w-5" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={cancelEditSession}
              className="rounded-full px-2.5 py-1 text-[11px] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!editTitle.trim() || savingSessionMeta}
              className="inline-flex items-center gap-1 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3 py-1 text-[11px] font-medium transition cursor-pointer disabled:opacity-40"
            >
              <Check className="h-3 w-3" />
              Save
            </button>
          </div>
        </form>
      );
    }

    return (
      <div
        key={s.id}
        onClick={() => void openSession(s)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            void openSession(s);
          }
        }}
        className={`group relative rounded-xl px-3 py-2.5 text-left transition cursor-pointer ${
          active
            ? "bg-white/[0.08] text-zinc-50"
            : isMenuOpen
              ? "bg-white/[0.06] text-zinc-100"
              : "text-zinc-300 hover:bg-white/[0.045] hover:text-zinc-100"
        }`}
      >
        {/* Full-width conversation text (zero reserved space when idle) */}
        <div className="flex items-start gap-2.5 w-full min-w-0">
          {stickerId && stickerMeta && (
            <span
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${stickerMeta.bgClass}`}
            >
              <WinSticker id={stickerId} className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[0.84rem] leading-snug line-clamp-2 break-words">
              {s.title}
            </div>
            <div className="text-[11px] text-zinc-500">
              {formatRelativeTalkDate(s.updatedAt)}
            </div>
          </div>
        </div>

        {/* Floating 3-dot menu button (appears cleanly on hover / focus / open) */}
        <div
          className={`absolute right-1.5 top-2 flex items-center pl-4 rounded-r-xl transition-opacity duration-150 ${
            isMenuOpen
              ? "opacity-100"
              : "opacity-70 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100"
          }`}
        >
          <button
            type="button"
            onClick={(e) => openSessionMenu(s.id, e)}
            aria-label={`Options for ${s.title}`}
            aria-expanded={isMenuOpen}
            className={`flex h-7 w-7 items-center justify-center rounded-lg backdrop-blur-sm transition cursor-pointer ${
              isMenuOpen
                ? "bg-[var(--bg-elevated)] text-zinc-100 shadow-sm"
                : "bg-[var(--bg-sidebar)]/90 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.1]"
            }`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  const renderPastTalksList = (isMobile = false) => (
    <div className="flex h-full flex-col min-h-0">
      <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-3 border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <History className="h-4 w-4 text-zinc-500 shrink-0" />
          <span className="text-sm font-medium text-zinc-200 truncate">
            Past Talks
          </span>
          {activeTalks.length > 0 && (
            <span className="text-xs text-zinc-500 tabular-nums">
              ({activeTalks.length})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={startNewTalk}
            title="Start a fresh talk"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-2.5 py-1 text-xs text-zinc-200 transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(false)}
              aria-label="Close past talks"
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div
        onScroll={() => {
          if (sessionMenu) setSessionMenu(null);
        }}
        className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 space-y-0.5"
      >
        {activeTalks.length === 0 ? (
          <div className="px-2 py-8 text-center space-y-1.5">
            <p className="text-sm text-zinc-400">
              {archivedTalks.length > 0 ? "No active talks" : "No past talks yet"}
            </p>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Your private talks stay saved locally on your Mac.
            </p>
          </div>
        ) : (
          activeTalks.map(renderSessionRow)
        )}

        {/* Collapsible Archived Talks Section */}
        {archivedTalks.length > 0 && (
          <div className="pt-3 mt-3 border-t border-[var(--border-subtle)]/75 space-y-1">
            <button
              type="button"
              onClick={() => {
                setShowArchivedTalks((v) => !v);
                sfx.tick(480);
              }}
              aria-expanded={showArchivedTalks}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.03] transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Archive className="h-3.5 w-3.5 opacity-75" />
                <span>Archived ({archivedTalks.length})</span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  showArchivedTalks ? "rotate-180" : ""
                }`}
              />
            </button>

            <AnimatePresence initial={false}>
              {showArchivedTalks && (
                <motion.div
                  key="archived-talks-list"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: EASE_PEACE }}
                  className="overflow-hidden space-y-1 opacity-85"
                >
                  {archivedTalks.map(renderSessionRow)}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-1 min-h-0 w-full">
      {/* ==================== MAIN CONVERSATION COLUMN ==================== */}
      <div className="flex flex-1 min-h-0 min-w-0 flex-col">
        <div className="flex flex-1 min-h-0 flex-col w-full max-w-3xl mx-auto px-3 sm:px-8">
          {/* ==================== 1. CLEAN SPACIOUS HEADER ==================== */}
          <div className="shrink-0 pt-2 sm:pt-5 pb-2 sm:pb-3 border-b border-[var(--border-subtle)] space-y-2 sm:space-y-2.5">
            {headerEditing && activeSession ? (
              <form
                onSubmit={(e) => void handleSaveSessionMeta(activeSession.id, e)}
                className="rounded-2xl border border-emerald-400/30 bg-white/[0.04] p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    maxLength={120}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        cancelEditSession();
                      }
                    }}
                    placeholder="Name this talk..."
                    className="flex-1 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-black/20 px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={cancelEditSession}
                    className="rounded-full px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!editTitle.trim() || savingSessionMeta}
                    className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    Save
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-zinc-500 mr-1">Icon:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditIcon("");
                      sfx.tick(460);
                    }}
                    title="Default icon"
                    className={`flex h-7 px-2.5 items-center justify-center rounded-lg text-[11px] border transition cursor-pointer ${
                      editIcon === ""
                        ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
                        : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    None
                  </button>
                  {WIN_STICKERS.map((st) => {
                    const selected = editIcon === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setEditIcon(st.id);
                          sfx.tick(540);
                        }}
                        title={st.label}
                        aria-label={`Choose ${st.label} icon`}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg border transition cursor-pointer ${
                          selected
                            ? "border-emerald-400/55 bg-white/[0.12]"
                            : "border-transparent bg-white/[0.03] hover:bg-white/[0.08]"
                        }`}
                      >
                        <WinSticker id={st.id} className="h-4 w-4" />
                      </button>
                    );
                  })}
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-3">
                {/* Generous Full-Width Active Talk Title + Icon (clickable to edit when active) */}
                {activeSession ? (
                  <button
                    type="button"
                    onClick={(e) => openHeaderEdit(activeSession, e)}
                    title="Click to rename or change icon"
                    className="group flex items-center gap-2.5 flex-1 min-w-0 -ml-2 px-2 py-1 rounded-xl text-left hover:bg-white/[0.045] transition cursor-pointer"
                  >
                    {(() => {
                      const activeSticker = asStickerId(activeSession.icon);
                      const stickerMeta = activeSticker
                        ? WIN_STICKERS.find((w) => w.id === activeSticker)
                        : null;
                      return activeSticker && stickerMeta ? (
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full shrink-0 ${stickerMeta.bgClass}`}
                        >
                          <WinSticker id={activeSticker} className="h-5 w-5" />
                        </span>
                      ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-300 shrink-0">
                          <MessageCircleHeart className="h-4 w-4" />
                        </span>
                      );
                    })()}
                    <h1 className="font-serif-soft text-lg sm:text-[1.2rem] text-zinc-100 truncate min-w-0">
                      {activeSession.title}
                    </h1>
                    <Pencil className="h-3.5 w-3.5 text-zinc-500 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0" />
                  </button>
                ) : (
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <span className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-300 shrink-0">
                      <MessageCircleHeart className="h-4 w-4" />
                    </span>
                    <span className="sm:hidden text-xs text-zinc-500">New talk</span>
                    <h1 className="hidden sm:block font-serif-soft text-[1.2rem] text-zinc-100 truncate min-w-0 flex-1">
                      Talk
                    </h1>
                  </div>
                )}

                {/* Quiet, Minimal Icon Controls */}
                <div className="flex items-center gap-1 shrink-0">
                  {activeSession && (
                    <button
                      type="button"
                      onClick={(e) => openSessionMenu(activeSession.id, e, "header")}
                      title="Talk options (rename, archive, delete)"
                      aria-label="Talk options"
                      aria-expanded={
                        sessionMenu?.sessionId === activeSession.id &&
                        sessionMenu?.source === "header"
                      }
                      className={`flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
                        sessionMenu?.sessionId === activeSession.id &&
                        sessionMenu?.source === "header"
                          ? "text-zinc-100 bg-white/[0.08]"
                          : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                      }`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  )}

                  {messages.length > 0 && (
                    <button
                      type="button"
                      onClick={startNewTalk}
                      title="Start a new talk"
                      aria-label="Start a new talk"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}

                  {/* Desktop Right-Pane Toggle (lg+) - subdued icon only */}
                  <button
                    type="button"
                    onClick={toggleDesktopHistory}
                    aria-expanded={desktopHistoryOpen}
                    aria-label={
                      desktopHistoryOpen
                        ? `Hide past talks (${activeTalks.length})`
                        : `Show past talks (${activeTalks.length})`
                    }
                    title={
                      desktopHistoryOpen
                        ? `Hide past talks (${activeTalks.length})`
                        : `Past talks (${activeTalks.length})`
                    }
                    className={`hidden lg:flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
                      desktopHistoryOpen
                        ? "text-zinc-200 bg-white/[0.06] hover:bg-white/[0.1]"
                        : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]"
                    }`}
                  >
                    {desktopHistoryOpen ? (
                      <PanelRightClose className="h-4 w-4" />
                    ) : (
                      <PanelRightOpen className="h-4 w-4" />
                    )}
                  </button>

                  {/* Mobile / Tablet Slide-Over Trigger (< lg) - subdued icon only */}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileHistoryOpen(true);
                      sfx.tick(520);
                    }}
                    aria-label={`Past talks (${activeTalks.length})`}
                    title={`Past talks (${activeTalks.length})`}
                    className="flex lg:hidden h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition cursor-pointer"
                  >
                    <History className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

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
              className="flex-1 min-h-0 overflow-y-auto -mx-2 px-3 sm:-mx-4 sm:px-6 py-4 sm:py-6"
            >
              {messages.length === 0 && !thinking ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="min-h-full flex flex-col items-center justify-center text-center space-y-4 sm:space-y-7 pt-2 sm:pt-4 pb-3 sm:pb-6"
                >
                  {/* Calm Fixed-Size Presence Emblem (pure opacity breathe) */}
                  <div className="relative flex h-12 w-12 sm:h-20 sm:w-20 items-center justify-center">
                    <span
                      aria-hidden
                      style={{
                        background:
                          "radial-gradient(circle, rgba(153,167,141,0.3) 0%, rgba(153,167,141,0.1) 44%, transparent 68%)",
                      }}
                      className="pointer-events-none absolute -inset-6 sm:-inset-7 rounded-full mirror-breathe"
                    />
                    <span className="relative h-10 w-10 sm:h-12 sm:w-12 rounded-full border border-emerald-400/30 bg-emerald-400/10 flex items-center justify-center">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-300/85" />
                    </span>
                  </div>

                  <div className="space-y-1.5 sm:space-y-2 max-w-md mx-auto">
                    <h1 className="font-serif-soft text-2xl sm:text-4xl text-zinc-50 leading-tight">
                      What&apos;s on your mind?
                    </h1>
                    <p className="text-xs sm:text-base text-zinc-400 leading-relaxed">
                      Talk through a feeling, untangle a moment, or practice what you want to say - at your own pace.
                    </p>
                  </div>

                  {/* Saved Pattern Quick Starters */}
                  {softSpots.length > 0 && (
                    <div className="space-y-2 max-w-full sm:max-w-xl mx-auto">
                      <div className="text-[11px] sm:text-xs text-zinc-500">From your Patterns</div>
                      <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
                        {softSpots.slice(0, 3).map((spot) => (
                          <button
                            key={spot.id}
                            type="button"
                            onClick={() =>
                              void sendMessage(
                                `A pattern I'm working on ("${spot.title}") has been coming up lately. Can we talk through it?`
                              )
                            }
                            className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-amber-400/25 bg-amber-500/[0.08] hover:bg-amber-500/[0.15] px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm text-amber-200 transition cursor-pointer max-w-[85vw] sm:max-w-[420px]"
                          >
                            <Feather className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                            <span className="truncate">{spot.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Universal Gentle Starters (Reflect + Rehearsal seamlessly unified) */}
                  <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2.5 max-w-2xl mx-auto">
                    {UNIVERSAL_STARTERS.map((st) => (
                      <button
                        key={st.label}
                        type="button"
                        onClick={() => void sendMessage(st.prompt)}
                        className="rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] hover:border-[var(--border-strong)] px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm text-zinc-300 hover:text-zinc-50 transition cursor-pointer"
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </motion.div>
              ) : (
                <div className="space-y-7 pb-4">
                  {messages.map((msg, idx) => {
                    const isLastMessage = idx === messages.length - 1;
                    const isActivelyStreamingThis =
                      msg.role !== "user" && streaming && isLastMessage;
                    const isSpeakingThis = speakingMessageId === msg.id && audioSpeaking;

                    return (
                      <TalkMessageRow
                        key={msg.id}
                        msg={msg}
                        isActivelyStreaming={isActivelyStreamingThis}
                        isSpeakingThis={isSpeakingThis}
                        isCopied={copiedId === msg.id}
                        onCopy={handleCopyMessage}
                      />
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
                          duration: 2.8,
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
                            transition={{ duration: 0.36, ease: EASE_SILK }}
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
                              opacity: [0.25, 0.85, 0.25],
                              y: [0, -2, 0],
                            }}
                            transition={{
                              duration: 1.95,
                              repeat: Infinity,
                              delay: i * 0.28,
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
      <div className="shrink-0 pt-2 pb-2.5 sm:pb-6 space-y-2 sm:space-y-2.5 border-t border-[var(--border-subtle)]/60">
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

        {/* Gentle Immediate Human Support Card (only when crisis signal is detected) */}
        <AnimatePresence>
          {turnSignals?.crisis && !crisisDismissed && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.25, ease: EASE_PEACE }}
              className="rounded-2xl border border-rose-400/30 bg-rose-500/[0.08] px-4 py-3 text-xs text-rose-100 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <HeartHandshake className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-medium text-rose-100">
                      You don&apos;t have to carry this alone right now.
                    </p>
                    <p className="text-rose-200/80 leading-relaxed">
                      A real person is available 24/7, free and confidential, if you want immediate support.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCrisisDismissed(true)}
                  aria-label="Dismiss support note"
                  className="text-rose-200/60 hover:text-rose-100 p-1 cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <a
                  href="tel:988"
                  className="inline-flex items-center gap-1.5 rounded-full bg-rose-200 text-zinc-950 hover:bg-white px-3 py-1.5 text-xs font-medium transition"
                >
                  <Phone className="h-3 w-3" /> Call or text 988 (US/Canada)
                </a>
                <a
                  href="https://findahelpline.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-rose-300/35 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs text-rose-100 transition"
                >
                  Find a helpline worldwide <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inline Quick-Save Bar (Small Win / Pattern / Epiphany) */}
        <AnimatePresence>
          {quickSaveType && (
            <motion.form
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              onSubmit={handleQuickSave}
              onKeyDown={handleFormModEnter}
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
                    : quickSaveType === "epiphany"
                      ? "Write the realization you want to keep..."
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

        {/* Queued Follow-Up Messages (Claude / Antigravity-style queue) */}
        <AnimatePresence initial={false}>
          {queuedMessages.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.22, ease: EASE_PEACE }}
              className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      thinking || streaming
                        ? "bg-emerald-300/85 mirror-breathe"
                        : "bg-amber-300/80"
                    }`}
                  />
                  <span className="font-medium text-zinc-300">
                    Queued ({queuedMessages.length})
                  </span>
                  <span className="text-zinc-500 truncate">
                    {thinking || streaming
                      ? "Will send automatically after this reply"
                      : "Paused - tap send whenever you're ready"}
                  </span>
                </div>
                {queuedMessages.length > 1 && (
                  <button
                    type="button"
                    onClick={clearQueuedMessages}
                    className="text-zinc-500 hover:text-zinc-200 transition cursor-pointer shrink-0"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {queuedMessages.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)]/80 bg-white/[0.02] px-3 py-1.5"
                  >
                    <p className="text-xs text-zinc-200 line-clamp-2 flex-1 min-w-0 leading-relaxed">
                      {item.text}
                    </p>
                    <div className="flex items-center gap-1 shrink-0">
                      {!thinking && !streaming && (
                        <button
                          type="button"
                          onClick={() => {
                            const remaining = queuedMessagesRef.current.filter(
                              (m) => m.id !== item.id
                            );
                            queuedMessagesRef.current = remaining;
                            setQueuedMessages(remaining);
                            void sendMessage(item.text);
                          }}
                          title="Send now"
                          aria-label="Send queued message now"
                          className="inline-flex items-center gap-1 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-2.5 py-1 text-[11px] font-medium transition cursor-pointer"
                        >
                          <ArrowUp className="h-3 w-3" /> Send
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => editQueuedMessage(item)}
                        title="Edit in composer"
                        aria-label="Edit queued message"
                        className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] transition cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQueuedMessage(item.id)}
                        title="Remove from queue"
                        aria-label="Remove queued message"
                        className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 hover:text-rose-300 hover:bg-white/[0.07] transition cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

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

        {/* Unified Calm Composer Card (Input + Single-Line Integrated Toolbar) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className={`mirror-card composer-shell rounded-3xl px-3.5 pt-2.5 pb-2 sm:px-5 sm:pt-3.5 sm:pb-2.5 ${
            isRecording
              ? "border-rose-400/45 bg-rose-500/[0.06]"
              : ""
          }`}
        >
          {isRecording ? (
            <div className="flex items-center justify-between gap-3 py-1.5">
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
            <div className="space-y-2">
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
                    ? "Transcribing your voice softly..."
                    : thinking || streaming
                      ? "Keep writing to queue your next thought..."
                      : "Write or speak freely..."
                }
                disabled={transcribing}
                className="composer-field w-full resize-none bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none max-h-[168px] leading-relaxed"
              />

              {/* Single-Line Integrated Toolbar (gracefully wraps on extra-narrow phones, zero overlap) */}
              <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1.5 pt-0.5">
                {/* Left: Contextual Save Menu + Coach + Grounding Breath */}
                <div className="flex items-center gap-1 min-w-0 shrink-0">
                  {messages.length >= 2 && !thinking && !streaming && (
                    <>
                      {/* Compact "+ Save" Popover Menu (Small Win / Pattern / Epiphany) */}
                      <div ref={saveMenuRef} className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setSaveMenuOpen((v) => !v);
                            sfx.tick(500);
                          }}
                          aria-expanded={saveMenuOpen}
                          aria-haspopup="menu"
                          title="Save a Small Win, Pattern, or Epiphany from this talk"
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs transition cursor-pointer ${
                            turnSignals?.suggestAction === "win"
                              ? "bg-amber-500/14 text-amber-200 hover:bg-amber-500/20"
                              : turnSignals?.suggestAction === "pattern"
                                ? "bg-rose-500/14 text-rose-200 hover:bg-rose-500/20"
                                : turnSignals?.suggestAction === "epiphany"
                                  ? "bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/22"
                                  : saveMenuOpen
                                    ? "bg-white/[0.08] text-zinc-100"
                                    : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]"
                          }`}
                        >
                          <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {turnSignals?.suggestAction === "win"
                              ? "Save win"
                              : turnSignals?.suggestAction === "pattern"
                                ? "Save pattern"
                                : turnSignals?.suggestAction === "epiphany"
                                  ? "Keep epiphany"
                                  : "Save"}
                          </span>
                          <ChevronDown
                            className={`h-3 w-3 opacity-70 transition-transform duration-150 ${
                              saveMenuOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        <AnimatePresence>
                          {saveMenuOpen && (
                            <motion.div
                              role="menu"
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: 4 }}
                              transition={{ duration: 0.16, ease: EASE_PEACE }}
                              className="absolute bottom-full left-0 mb-2 z-30 w-52 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl space-y-0.5"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setSaveMenuOpen(false);
                                  setQuickSaveType("win");
                                  sfx.tick(520);
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition cursor-pointer ${
                                  turnSignals?.suggestAction === "win"
                                    ? "bg-amber-500/12 text-amber-100 hover:bg-amber-500/18"
                                    : "text-zinc-200 hover:bg-white/[0.07] hover:text-zinc-50"
                                }`}
                              >
                                <span className="inline-flex items-center gap-2">
                                  <Flower2 className="h-3.5 w-3.5 text-amber-300" />
                                  <span>Small Win</span>
                                </span>
                                {turnSignals?.suggestAction === "win" && (
                                  <span className="text-[10px] text-amber-300/90">
                                    Suggested
                                  </span>
                                )}
                              </button>

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setSaveMenuOpen(false);
                                  setQuickSaveType("softspot");
                                  sfx.tick(520);
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition cursor-pointer ${
                                  turnSignals?.suggestAction === "pattern"
                                    ? "bg-rose-500/12 text-rose-100 hover:bg-rose-500/18"
                                    : "text-zinc-200 hover:bg-white/[0.07] hover:text-zinc-50"
                                }`}
                              >
                                <span className="inline-flex items-center gap-2">
                                  <Feather className="h-3.5 w-3.5 text-rose-300" />
                                  <span>Pattern</span>
                                </span>
                                {turnSignals?.suggestAction === "pattern" && (
                                  <span className="text-[10px] text-rose-300/90">
                                    Suggested
                                  </span>
                                )}
                              </button>

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setSaveMenuOpen(false);
                                  setQuickSaveType("epiphany");
                                  sfx.tick(520);
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition cursor-pointer ${
                                  turnSignals?.suggestAction === "epiphany"
                                    ? "bg-indigo-500/14 text-indigo-100 hover:bg-indigo-500/20"
                                    : "text-zinc-200 hover:bg-white/[0.07] hover:text-zinc-50"
                                }`}
                              >
                                <span className="inline-flex items-center gap-2">
                                  <BookOpen className="h-3.5 w-3.5 text-indigo-300" />
                                  <span>Epiphany</span>
                                </span>
                                {turnSignals?.suggestAction === "epiphany" && (
                                  <span className="text-[10px] text-indigo-300/90">
                                    Suggested
                                  </span>
                                )}
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          void sendMessage(
                            "Coach me honestly here - should I send anything or hold back, and if it makes sense to reply, what's a calm, plain-language way to say it?"
                          )
                        }
                        title="Ask for honest coaching on whether to hold back or respond"
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-emerald-300/90 hover:text-emerald-200 hover:bg-emerald-500/10 transition cursor-pointer shrink-0"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Coach</span>
                      </button>

                      {(turnSignals?.isFlooded || turnSignals?.intent === "grounding") &&
                        !turnSignals?.crisis && (
                          <button
                            type="button"
                            onClick={() => {
                              sfx.tick(460);
                              window.dispatchEvent(new CustomEvent("lovemyself:open-breath"));
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/12 hover:bg-sky-500/20 px-2.5 py-1.5 text-xs text-sky-200 transition cursor-pointer shrink-0"
                          >
                            <Wind className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">60s breath</span>
                          </button>
                        )}
                    </>
                  )}
                </div>

                {/* Right: Quiet Context + Voice Toggles + Mic + Send/Stop */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <TermTooltip
                    title="My Context (100% Local)"
                    definition="Shares a quiet summary of your relevant Patterns, Epiphanies, Small Wins, and recent Pulses with your local Ollama model so replies fit your actual life."
                    cue="Stays strictly offline on your Mac. Turn off anytime for a blank-slate talk."
                    className="no-underline"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIncludeContext((v) => !v);
                        sfx.tick(500);
                      }}
                      aria-label={includeContext ? "My Context is on" : "My Context is off"}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs transition cursor-pointer ${
                        includeContext
                          ? "bg-amber-500/10 text-amber-200/95 hover:bg-amber-500/16"
                          : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden sm:inline">Context</span>
                    </button>
                  </TermTooltip>

                  <div
                    className={`inline-flex items-center rounded-full transition ${
                      ttsEnabled
                        ? "bg-emerald-500/10 text-emerald-200/95"
                        : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={toggleTts}
                      title={
                        ttsEnabled
                          ? "Voice replies on (click to mute)"
                          : "Voice replies muted (click to turn on)"
                      }
                      aria-label={ttsEnabled ? "Mute voice replies" : "Enable voice replies"}
                      className="inline-flex items-center justify-center rounded-l-full px-2 py-1.5 transition cursor-pointer"
                    >
                      {ttsEnabled ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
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
                        className="hidden sm:inline-flex border-l border-emerald-400/20 rounded-r-full pl-1.5 pr-2 py-1.5 font-mono text-[11px] text-emerald-200/90 hover:text-emerald-50 hover:bg-emerald-400/10 transition cursor-pointer"
                      >
                        {formatVoiceSpeed(voiceSpeed)}
                      </button>
                    )}
                  </div>

                  <span
                    aria-hidden
                    className="hidden sm:block h-4 w-px bg-[var(--border-subtle)] mx-0.5"
                  />

                  {/* Voice Input (Local whisper.cpp STT) */}
                  <button
                    type="button"
                    onClick={() => void startVoiceRecording()}
                    disabled={transcribing || !whisperReady}
                    aria-label="Speak your message"
                    title={
                      whisperReady
                        ? "Speak naturally (transcribed 100% locally via whisper.cpp)"
                        : "Local whisper.cpp isn't ready yet - check Settings"
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.07] hover:text-zinc-100 transition cursor-pointer disabled:opacity-35 shrink-0"
                  >
                    {transcribing ? (
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </button>

                  {/* Stop Generating + Queue / Send Controls */}
                  {thinking || streaming ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {input.trim() && (
                        <button
                          type="submit"
                          disabled={transcribing}
                          aria-label="Queue message"
                          title="Queue message to send next"
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3 text-xs font-medium transition cursor-pointer shrink-0"
                        >
                          <span>Queue</span>
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={stopGenerating}
                        aria-label="Stop response"
                        title="Stop generating"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.09] text-zinc-100 hover:bg-white/[0.15] transition cursor-pointer shrink-0"
                      >
                        <Square className="h-3 w-3 fill-current" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim() || transcribing}
                      aria-label="Send message"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 hover:bg-white transition cursor-pointer disabled:opacity-35 shrink-0"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </form>

        <p
          title={`Running 100% locally with ${ollamaModel}${layaInfo?.ready || turnSignals?.engine === "laya" ? " · Laya local routing" : ""}`}
          className="text-center text-[11px] text-zinc-600/85 hover:text-zinc-500 transition-colors select-none"
        >
          Private on your Mac · Not a substitute for therapy.
        </p>
      </div>
        </div>
      </div>

      {/* ==================== DESKTOP COLLAPSIBLE RIGHT PANE: PAST TALKS (lg+) ==================== */}
      <div
        className={`hidden lg:block shrink-0 h-full overflow-hidden transition-[width] duration-[360ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
          desktopHistoryOpen ? "w-[280px]" : "w-0"
        }`}
      >
        <aside
          aria-label="Past private talks"
          aria-hidden={!desktopHistoryOpen}
          className={`h-full w-[280px] border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            desktopHistoryOpen
              ? "translate-x-0 opacity-100"
              : "translate-x-3 opacity-0 pointer-events-none"
          }`}
        >
          {renderPastTalksList(false)}
        </aside>
      </div>

      {/* ==================== MOBILE / TABLET SLIDE-OVER DRAWER (< lg, portaled above sticky header) ==================== */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {mobileHistoryOpen && (
              <div className="fixed inset-0 z-[105] lg:hidden">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={TRANSITION_BACKDROP}
                  onClick={() => setMobileHistoryOpen(false)}
                  className="fixed inset-0 bg-black/55 backdrop-blur-sm"
                />
                <motion.aside
                  aria-label="Past private talks"
                  initial={{ x: "100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "100%" }}
                  drag="x"
                  dragDirectionLock
                  dragConstraints={{ left: 0, right: 320 }}
                  dragElastic={{ left: 0.04, right: 0.08 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.x > 72 || info.velocity.x > 380) {
                      setMobileHistoryOpen(false);
                      sfx.tick(440);
                    }
                  }}
                  transition={{ duration: 0.36, ease: EASE_PEACE }}
                  className="fixed inset-y-0 right-0 w-[84vw] max-w-[300px] border-l border-[var(--border-strong)] bg-[var(--bg-sidebar)] shadow-2xl pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
                >
                  {renderPastTalksList(true)}
                </motion.aside>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* ==================== PORTALED 3-DOT CONVERSATION MENU ==================== */}
      {sessionMenu &&
        typeof document !== "undefined" &&
        (() => {
          const targetSession = sessions.find((x) => x.id === sessionMenu.sessionId);
          if (!targetSession) return null;
          return createPortal(
            <div
              ref={sessionMenuRef}
              role="menu"
              style={{
                position: "fixed",
                top: sessionMenu.top,
                left: sessionMenu.left,
              }}
              onClick={(e) => e.stopPropagation()}
              className="z-[110] w-48 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl space-y-0.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  const fromHeader = sessionMenu.source === "header";
                  setSessionMenu(null);
                  if (fromHeader) {
                    openHeaderEdit(targetSession, e);
                  } else {
                    openEditSession(targetSession, e);
                  }
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.07] hover:text-zinc-50 transition cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5 text-zinc-400" />
                <span>Rename &amp; icon</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  setSessionMenu(null);
                  void handleToggleArchiveSession(targetSession, e);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.07] hover:text-zinc-50 transition cursor-pointer"
              >
                {targetSession.archived ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5 text-amber-300/85" />
                    <span>Unarchive</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Archive</span>
                  </>
                )}
              </button>

              <div className="my-1 border-t border-[var(--border-subtle)]" />

              {sessionMenu.confirmDelete ? (
                <div className="rounded-xl bg-rose-500/10 border border-rose-400/25 p-2 space-y-2">
                  <div className="text-[11px] text-rose-200 px-1">
                    Delete this talk?
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSessionMenu((curr) =>
                          curr ? { ...curr, confirmDelete: false } : null
                        )
                      }
                      className="rounded-lg px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.06] transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        setSessionMenu(null);
                        deleteSession(targetSession.id, e);
                      }}
                      className="rounded-lg bg-rose-500/80 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-medium text-white transition cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    sfx.tick(430);
                    setSessionMenu((curr) =>
                      curr ? { ...curr, confirmDelete: true } : null
                    );
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-rose-300/90 hover:bg-rose-500/12 hover:text-rose-200 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>,
            document.body
          );
        })()}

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
