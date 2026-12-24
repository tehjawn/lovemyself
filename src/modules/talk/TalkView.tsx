"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  Download,
  Feather,
  Flower2,
  History,
  MessageCircleHeart,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { audioSanctuary } from "@/lib/audioController";
import { sfx } from "@/lib/sfx";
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

const UNIVERSAL_STARTERS: { label: string; prompt: string; mode: TalkMode }[] = [
  {
    label: "Something from today is still sitting with me",
    prompt: "Something happened today that's still sitting with me and I want to untangle it.",
    mode: "reflect",
  },
  {
    label: "Help me figure out what I actually want to say",
    prompt: "I have something important to bring up with someone, and I want help finding calm, honest words.",
    mode: "reflect",
  },
  {
    label: "Rehearse a tough conversation",
    prompt: "I'd like to rehearse a tricky conversation before I have it. Can we role-play it together?",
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

export function TalkView() {
  const webMode = isWebMode();

  const [sessions, setSessions] = useState<TalkSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TalkMessage[]>([]);
  const [softSpots, setSoftSpots] = useState<SoftSpotRecord[]>([]);
  const [ollamaReady, setOllamaReady] = useState<boolean | null>(null);
  const [ollamaModel, setOllamaModel] = useState<string>("qwen2.5:14b");

  const [mode, setMode] = useState<TalkMode>("reflect");
  const [includeContext, setIncludeContext] = useState(true);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  // Quick inline save to Small Wins or Soft Spots
  const [quickSaveType, setQuickSaveType] = useState<"win" | "softspot" | null>(null);
  const [quickSaveText, setQuickSaveText] = useState("");
  const [quickSaveDone, setQuickSaveDone] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const loadTalkState = async (sessionId?: string | null) => {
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
  };

  useEffect(() => {
    if (webMode) return;
    loadTalkState();
    fetch("/api/soft-spots", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.softSpots) setSoftSpots(d.softSpots);
      })
      .catch(() => {});
  }, [webMode]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  // ==================== HOSTED WEB MODE PREVIEW ====================
  if (webMode) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-3xl mx-auto space-y-8 py-4"
      >
        <div className="text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
            <MessageCircleHeart className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl text-zinc-50">Talk</h1>
            <p className="text-sm text-zinc-400 max-w-lg mx-auto leading-relaxed">
              A quiet, private conversation space powered 100% locally on your Mac via Ollama.
              Nothing you share ever leaves your device or touches a cloud server.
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
            <span>100% offline · Ollama</span>
          </div>

          <div className="space-y-4 text-sm">
            <div className="flex justify-end">
              <div className="max-w-md rounded-2xl rounded-br-sm bg-white/[0.07] px-4 py-3 text-zinc-100">
                My friend cancelled dinner last minute and I felt way more stung than I expected.
              </div>
            </div>
            <div className="max-w-lg space-y-1 text-zinc-300 leading-relaxed">
              <p>
                That sting makes total sense when you were looking forward to feeling close.
                Sometimes a last-minute change taps an older tender spot faster than logic can catch up.
              </p>
              <p className="text-zinc-200">
                What story went through your head in the first ten seconds after you saw their text?
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4 text-xs text-zinc-500">
            <span className="rounded-full bg-white/[0.03] px-3 py-1">
              Knows your Soft Spots privately
            </span>
            <span className="rounded-full bg-white/[0.03] px-3 py-1">
              Rehearse real conversations
            </span>
            <span className="rounded-full bg-white/[0.03] px-3 py-1">
              Save Small Wins inline
            </span>
          </div>
        </div>
      </motion.div>
    );
  }

  // ==================== LOCAL STREAMING SEND ====================
  const sendMessage = async (textOverride?: string, modeOverride?: TalkMode) => {
    const text = (textOverride ?? input).trim();
    if (!text || thinking || streaming) return;

    const activeMode = modeOverride ?? mode;
    if (modeOverride && modeOverride !== mode) {
      setMode(modeOverride);
    }

    setError(null);
    setInput("");
    setQuickSaveType(null);
    setQuickSaveDone(null);
    sfx.tick(560);

    const tempUserId = `tmp-u-${Date.now()}`;
    const tempAssistantId = `tmp-a-${Date.now()}`;
    const nowIso = new Date().toISOString();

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

    try {
      const res = await fetch("/api/talk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
      let startedAssistant = false;
      let resolvedSessionId = activeSessionId;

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
                  content: ev.text || "",
                  createdAt: new Date().toISOString(),
                },
              ]);
            } else {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...m, content: m.content + (ev.text || "") }
                    : m
                )
              );
            }
          } else if (ev.type === "done") {
            if (ev.sessions) setSessions(ev.sessions);
            if (ev.assistantMessageId) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...m, id: ev.assistantMessageId! }
                    : m
                )
              );
            }
          } else if (ev.type === "error") {
            throw new Error(ev.error || "Conversation interrupted");
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setThinking(false);
      setStreaming(false);
    }
  };

  const startNewTalk = () => {
    setActiveSessionId(null);
    setMessages([]);
    setError(null);
    setQuickSaveType(null);
    setQuickSaveDone(null);
    setShowHistory(false);
    audioSanctuary.stopSpeaking();
    sfx.tick(500);
    textareaRef.current?.focus();
  };

  const openSession = async (session: TalkSession) => {
    setShowHistory(false);
    setError(null);
    setQuickSaveType(null);
    setQuickSaveDone(null);
    sfx.tick(520);
    await loadTalkState(session.id);
  };

  const deleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    sfx.tick(340);
    const res = await fetch(`/api/talk?sessionId=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      setSessions(data.sessions || []);
      if (activeSessionId === id) {
        setActiveSessionId(null);
        setMessages([]);
      }
    }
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
        setQuickSaveDone("Saved to Soft Spots");
        setQuickSaveText("");
        setQuickSaveType(null);
      }
    }
  };

  return (
    <div className="max-w-3xl mx-auto flex flex-col min-h-[calc(100vh-8.5rem)] justify-between gap-6">
      {/* 1. Calm Top Bar: Mode Switcher + Context Toggle + History */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Reflect | Role-play Mode Switch */}
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode("reflect");
                sfx.tick(520);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition cursor-pointer ${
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
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition cursor-pointer ${
                mode === "roleplay"
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Role-play
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Personal Context Toggle */}
            <button
              type="button"
              onClick={() => {
                setIncludeContext((v) => !v);
                sfx.tick(500);
              }}
              title="Privately include your Soft Spots & Weekly Check-in focus so replies feel tailored to you"
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition cursor-pointer border ${
                includeContext
                  ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              My context {includeContext ? "on" : "off"}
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
                    ? "border-[var(--border-strong)] bg-white/[0.07] text-zinc-100"
                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100"
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Past ({sessions.length})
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
              <div className="mirror-card rounded-2xl p-3 space-y-1 max-h-60 overflow-y-auto">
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
                        if (e.key === "Enter" || e.key === " ") openSession(s);
                      }}
                      className={`group flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs transition cursor-pointer ${
                        active
                          ? "bg-white/[0.08] text-zinc-100"
                          : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="truncate">{s.title}</span>
                        <span className="text-[10px] text-zinc-500 shrink-0">
                          · {s.mode === "roleplay" ? "Role-play" : "Reflect"} ·{" "}
                          {formatShortDate(s.updatedAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => deleteSession(s.id, e)}
                        className="opacity-0 group-hover:opacity-100 rounded-md p-1 text-zinc-500 hover:text-rose-300 transition cursor-pointer shrink-0"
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
          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              Local Ollama ({ollamaModel}) is currently paused or offline. Start Ollama to chat privately.
            </span>
            <Link href="/vault" className="underline hover:text-amber-100">
              Check Settings
            </Link>
          </div>
        )}
      </div>

      {/* 2. Conversation Thread OR Calm Breathing Arrival */}
      <div className="flex-1 flex flex-col justify-center">
        {messages.length === 0 && !thinking ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center space-y-8 py-6"
          >
            {/* Breathing Presence Orb */}
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
              <motion.div
                aria-hidden
                animate={{
                  scale: [1, 1.18, 1],
                  opacity: [0.3, 0.6, 0.3],
                }}
                transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
                className="absolute inset-0 rounded-full bg-emerald-400/20 blur-xl"
              />
              <motion.div
                aria-hidden
                animate={{ scale: [1, 1.06, 1] }}
                transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
                className="h-12 w-12 rounded-full border border-emerald-400/35 bg-emerald-400/12 flex items-center justify-center"
              >
                <div className="h-3 w-3 rounded-full bg-emerald-300/85" />
              </motion.div>
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              <h1 className="text-3xl text-zinc-50 leading-tight">
                {mode === "roleplay"
                  ? "Who do you want to practice with?"
                  : "What's on your mind?"}
              </h1>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {mode === "roleplay"
                  ? "Describe the person and moment, and we'll walk through it together at your pace."
                  : "No rush and no judgment - just a quiet space to untangle what you're feeling."}
              </p>
            </div>

            {/* Soft Spot Quick Starters */}
            {softSpots.length > 0 && (
              <div className="space-y-2.5 max-w-xl mx-auto">
                <div className="text-xs text-zinc-500">From your Soft Spots</div>
                <div className="flex flex-wrap justify-center gap-2">
                  {softSpots.slice(0, 4).map((spot) => (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() =>
                        sendMessage(
                          mode === "roleplay"
                            ? `I want to role-play a moment involving my soft spot: "${spot.title}". Can you help set up a realistic scene?`
                            : `My soft spot "${spot.title}" has been coming up lately. Can we talk through it gently?`
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/[0.08] hover:bg-amber-500/[0.15] px-3.5 py-1.5 text-xs text-amber-200 transition cursor-pointer"
                    >
                      <Feather className="h-3 w-3 shrink-0" />
                      <span className="truncate max-w-[260px]">{spot.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Universal Gentle Starters */}
            <div className="flex flex-wrap justify-center gap-2 max-w-xl mx-auto">
              {UNIVERSAL_STARTERS.map((st) => (
                <button
                  key={st.label}
                  type="button"
                  onClick={() => sendMessage(st.prompt, st.mode)}
                  className="rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] hover:border-[var(--border-strong)] px-4 py-2 text-xs text-zinc-300 hover:text-zinc-50 transition cursor-pointer"
                >
                  {st.label}
                </button>
              ))}
            </div>
          </motion.div>
        ) : (
          <div className="flex-1 space-y-6 py-4 overflow-y-auto">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {isUser ? (
                    <div className="max-w-[85%] sm:max-w-[78%] rounded-3xl rounded-br-md border border-[var(--border-subtle)] bg-white/[0.06] px-5 py-3.5 text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="group max-w-[92%] sm:max-w-[85%] space-y-2">
                      <div className="text-base text-zinc-100 leading-relaxed whitespace-pre-wrap font-serif-soft">
                        {msg.content}
                      </div>
                      {!streaming && msg.content && (
                        <div className="flex items-center gap-2 opacity-60 group-hover:opacity-100 transition">
                          <button
                            type="button"
                            onClick={() =>
                              audioSanctuary.speak(msg.content, { force: true })
                            }
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
                            title="Listen softly"
                          >
                            <Volume2 className="h-3 w-3" /> Listen
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}

            {/* Soft Breathing Thinking Indicator */}
            {thinking && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-3 text-xs text-zinc-400 py-2"
              >
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <motion.span
                      key={i}
                      animate={{
                        opacity: [0.3, 1, 0.3],
                        scale: [0.85, 1.15, 0.85],
                      }}
                      transition={{
                        duration: 1.4,
                        repeat: Infinity,
                        delay: i * 0.22,
                        ease: "easeInOut",
                      }}
                      className="h-2 w-2 rounded-full bg-emerald-400/80"
                    />
                  ))}
                </div>
                <span>{mode === "roleplay" ? "Responding..." : "Listening gently..."}</span>
              </motion.div>
            )}

            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* 3. Composer + Gentle Wrap-Up Pills */}
      <div className="space-y-3 pt-2">
        {error && (
          <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {error}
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
              className="mirror-card rounded-2xl p-3 flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                value={quickSaveText}
                onChange={(e) => setQuickSaveText(e.target.value)}
                placeholder={
                  quickSaveType === "win"
                    ? "Name a small win from this talk..."
                    : "Name a soft spot you just noticed..."
                }
                className="flex-1 bg-transparent px-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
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
        {messages.length >= 2 && !thinking && !streaming && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-2">
              {mode === "roleplay" && (
                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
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
                <Feather className="h-3 w-3 text-rose-300" /> Add a Soft Spot
              </button>
            </div>

            {quickSaveDone && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                <Check className="h-3.5 w-3.5" /> {quickSaveDone}
                <Link
                  href={quickSaveDone.includes("Win") ? "/wins" : "/soft-spots"}
                  className="ml-1 inline-flex items-center gap-0.5 underline"
                >
                  View <ArrowRight className="h-3 w-3" />
                </Link>
              </span>
            )}
          </div>
        )}

        {/* Calm Message Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="mirror-card rounded-3xl p-2.5 pl-4 flex items-end gap-2 focus-within:border-[var(--border-strong)] transition"
        >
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
              mode === "roleplay"
                ? "Say what you'd reply, or describe the situation..."
                : "Write freely... (Enter to send)"
            }
            disabled={thinking || streaming}
            className="flex-1 resize-none bg-transparent py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none max-h-40 leading-relaxed"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking || streaming}
            aria-label="Send message"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 hover:bg-white transition cursor-pointer disabled:opacity-35 shrink-0"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </form>

        <p className="text-center text-[11px] text-zinc-500">
          100% private offline reflection with {ollamaModel} - not a substitute for licensed therapy.
        </p>
      </div>
    </div>
  );
}
