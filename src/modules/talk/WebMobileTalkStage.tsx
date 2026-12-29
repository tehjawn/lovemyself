"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUp,
  Check,
  KeyRound,
  Laptop,
  MessageCircleHeart,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import {
  getMobileTalkConfig,
  saveMobileTalkConfig,
  type MobileTalkConfig,
} from "@/lib/workspacePrefs";

interface WebTalkMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
}

const STORAGE_KEY = "lovemyself_web_talk_messages_v1";

const ZERO_SYCOPHANCY_SYSTEM_PROMPT = `You are a calm, plain-English emotional maturity coach inside LoveMyself.
Core Rules (Zero-Sycophancy & Boundary Enforcement):
- Protect the user's long-term integrity and the other person's stated boundaries, NOT the user's short-term anxiety.
- If the other person requested space or distance, DO NOT draft messages asking to talk, meet, clarify, or "find a quiet moment". Ban "I understand you need space, however..." loopholes. Recommend sending nothing or one brief, pressure-free acknowledgment.
- Never use corporate or therapy-bot jargon ("bandwidth", "hold space", "unpack", "validate your feelings", "I hear that you're feeling"). Use warm, direct, human English.
- Keep replies concise (2-4 short sentences) and end with at most one concrete, grounded question or plain-English option.
- If the user expresses suicidal ideation or immediate self-harm risk, provide the 988 Suicide & Crisis Lifeline plainly and compassionately.`;

const STARTER_PROMPTS = [
  "They asked for space and I keep wanting to send one more text.",
  "I got defensive in a conversation and want to clean it up without over-apologizing.",
  "Someone sent a dry reply and my mind is spiraling.",
  "I need to say no to a family favor without writing a whole essay.",
];

/** Built-in zero-sycophancy offline reflection responder (no cloud, no Ollama required) */
function buildOfflineGuidedReply(
  input: string,
  turnCount: number
): string {
  const lower = input.toLowerCase();

  // Crisis safety check first
  if (
    /\b(suicide|kill myself|end my life|hurt myself|self[- ]harm|don'?t want to live)\b/.test(
      lower
    )
  ) {
    return "I'm really glad you said this out loud. Please reach out to real human support right now: call or text 988 (US & Canada) to connect free and confidentially with someone trained to sit with you through this, or reach out to a trusted person nearby.";
  }

  // Space / boundary enforcement (zero loopholes!)
  if (
    /\b(need(s|ed)? space|asked for space|distance|pulling away|no contact|left on read|hasn'?t replied|haven'?t replied|quiet|ghost)\b/.test(
      lower
    )
  ) {
    if (turnCount === 0) {
      return "Pause before sending anything. When someone asks for space or goes quiet, reaching out to 'just clarify' or 'check in quickly' usually serves our own anxiety rather than their comfort. What feels hardest about sitting with the silence for the next 24 hours?";
    }
    return "Holding back when your chest feels tight is real emotional strength, not avoidance. The cleanest move here is sending nothing today and letting their boundary stand without loopholes. What is one small thing you can do for yourself tonight that isn't about waiting on your phone?";
  }

  // Defensiveness / repair
  if (
    /\b(defensive|snapped|yelled|argument|fight|messed up|apologize|sorry|repair|too sharp|harsh)\b/.test(
      lower
    )
  ) {
    if (turnCount === 0) {
      return "Catching your own defensiveness is already half the repair. A clean apology names what you did in one plain sentence without adding 'but you also...' or burying them in guilt. If you stripped out every excuse, what's the one-sentence version you actually want to own?";
    }
    return "That sounds clear and grounded. A simple structure that lands well: 'I got sharp earlier and you didn't deserve that tone. I'm sorry - can we reset when you're ready?' No over-explaining needed. Want to try practicing a quick 3-turn text thread in Scenarios too?";
  }

  // Saying no / guilt / boundaries
  if (
    /\b(say no|guilt|favor|family|mom|dad|parent|host|boundary|boundaries|over[- ]explain|people[- ]pleas)\b/.test(
      lower
    )
  ) {
    if (turnCount === 0) {
      return "You don't owe a courtroom defense for a simple no. The more reasons you give, the more openings someone has to negotiate. What is the shortest, kindest version of your answer - one sentence for what you can't do, and (if you want) one for what you can?";
    }
    return "Hold that exact clarity. Plain warmth ('I can't make it this weekend, and I'd love to see you next Sunday') respects both of you far more than saying yes with quiet resentment. Notice if the urge to add three more excuses shows up before you hit send.";
  }

  // Spiraling / anxious assumption
  if (
    /\b(spiral|anxious|overthink|dry|cold|mad at me|angry at me|mixed signal|weird tone)\b/.test(
      lower
    )
  ) {
    if (turnCount === 0) {
      return "Let's separate what actually happened from what your mind filled in during the first ten seconds. What are the bare, camera-level facts right now - minus the story about what they might be feeling?";
    }
    return "Notice how much lighter the bare facts feel than the worst-case story. Before reacting, ask yourself: is there a direct, low-pressure question you want answered, or is this a moment to wait until you're steadier?";
  }

  // General warm, grounded reflection
  if (turnCount === 0) {
    return "Take a beat with that. Before deciding what to say or do next, what feels most true underneath it right now - hurt, pressure, wanting closeness, or needing breathing room?";
  }
  if (turnCount === 1) {
    return "Thanks for naming that plainly. If you responded from your steadiest self tomorrow morning instead of today's urgency, what's the simplest, most honest one-line move?";
  }
  return "That sounds clear and grounded. Notice how different it feels to choose a steady response on purpose rather than reacting on autopilot. Whenever you want live AI back-and-forth on your phone, you can also connect your Mac's local Ollama or your own API key in the top-right settings icon.";
}

export function WebMobileTalkStage() {
  const [messages, setMessages] = useState<WebTalkMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<MobileTalkConfig>(() =>
    getMobileTalkConfig()
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WebTalkMessage[];
        if (Array.isArray(parsed)) setMessages(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const sendPrompt = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || busy) return;
    setError(null);
    sfx.messageSend();

    const userMsg: WebTalkMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      createdAt: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setBusy(true);

    try {
      let replyText = "";

      if (config.mode === "lan_ollama" && config.lanUrl.trim()) {
        const base = config.lanUrl.trim().replace(/\/+$/, "");
        const res = await fetch(`${base}/api/talk`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            history: nextHistory.slice(-10).map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });
        if (!res.ok) {
          throw new Error(`Local endpoint returned ${res.status}`);
        }
        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const data = await res.json();
          replyText = data.reply || data.message || "";
        } else {
          // Handle NDJSON / text streams cleanly
          const text = await res.text();
          const lines = text.split("\n").filter(Boolean);
          let assembled = "";
          for (const line of lines) {
            try {
              const obj = JSON.parse(line);
              if (obj.token) assembled += obj.token;
              else if (obj.reply) assembled = obj.reply;
            } catch {
              // ignore non-JSON chunks
            }
          }
          replyText = assembled || text.trim();
        }
      } else if (config.mode === "byok_openai" && config.byokApiKey.trim()) {
        const base = config.byokBaseUrl.trim().replace(/\/+$/, "");
        const res = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.byokApiKey.trim()}`,
          },
          body: JSON.stringify({
            model: config.byokModel.trim() || "gpt-4o-mini",
            temperature: 0.5,
            messages: [
              { role: "system", content: ZERO_SYCOPHANCY_SYSTEM_PROMPT },
              ...nextHistory.slice(-12).map((m) => ({
                role: m.role,
                content: m.content,
              })),
            ],
          }),
        });
        if (!res.ok) {
          throw new Error(`Provider returned ${res.status} - check your key or model.`);
        }
        const data = await res.json();
        replyText = data?.choices?.[0]?.message?.content?.trim() || "";
      } else {
        // Built-in 100% offline zero-sycophancy guided reflection coach
        await new Promise((r) => setTimeout(r, 340));
        const assistantCount = messages.filter((m) => m.role === "assistant").length;
        replyText = buildOfflineGuidedReply(trimmed, assistantCount);
      }

      if (!replyText) {
        const assistantCount = messages.filter((m) => m.role === "assistant").length;
        replyText = buildOfflineGuidedReply(trimmed, assistantCount);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: replyText,
          createdAt: Date.now(),
        },
      ]);
      sfx.messageArrive();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not reach your AI endpoint.";
      setError(`${msg} Falling back to built-in offline guidance.`);
      const assistantCount = messages.filter((m) => m.role === "assistant").length;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: buildOfflineGuidedReply(trimmed, assistantCount),
          createdAt: Date.now(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = (patch: Partial<MobileTalkConfig>) => {
    const updated = saveMobileTalkConfig(patch);
    setConfig(updated);
    setSavedNotice(true);
    sfx.tick(580);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const modeBadgeLabel =
    config.mode === "lan_ollama" && config.lanUrl
      ? "Connected to your local AI"
      : config.mode === "byok_openai" && config.byokApiKey
        ? `BYOK · ${config.byokModel}`
        : "Built-in Offline Coach";

  return (
    <div className="max-w-3xl mx-auto flex flex-col min-h-[calc(100dvh-10rem)] sm:min-h-[calc(100dvh-7rem)] space-y-4">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-400/25 bg-emerald-500/10 text-emerald-300 shrink-0">
            <MessageCircleHeart className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-serif-soft text-xl text-zinc-50 leading-none">
                Talk
              </h1>
              <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-0.5 text-[10.5px] text-zinc-400 truncate">
                {modeBadgeLabel}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
              Private reflection · Not therapy or crisis care (988)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                sfx.tick(460);
                setMessages([]);
                setError(null);
              }}
              title="Start a fresh chat"
              aria-label="Start a fresh chat"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              sfx.tick(520);
              setSettingsOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5 text-emerald-300/80" />
            <span className="hidden sm:inline">Connect AI</span>
          </button>
        </div>
      </div>

      {/* Collapsible Connection Panel: Built-in Offline | Your Mac/LAN Ollama | Optional BYOK */}
      <AnimatePresence>
        {settingsOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: EASE_PEACE }}
            className="overflow-hidden"
          >
            <div className="mirror-card rounded-3xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-medium text-zinc-100">
                  Choose how Talk runs on this device
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close AI settings"
                  className="rounded-full p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveConfig({ mode: "guided" })}
                  className={`rounded-2xl border p-3 text-left transition cursor-pointer space-y-1 ${
                    config.mode === "guided"
                      ? "border-emerald-400/50 bg-emerald-500/10"
                      : "border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                    Built-in Offline
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-snug">
                    Zero setup. Boundary-aware reflection prompts right in your browser.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveConfig({ mode: "lan_ollama" })}
                  className={`rounded-2xl border p-3 text-left transition cursor-pointer space-y-1 ${
                    config.mode === "lan_ollama"
                      ? "border-emerald-400/50 bg-emerald-500/10"
                      : "border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                    <Laptop className="h-3.5 w-3.5 text-emerald-300" />
                    Your Local Mac
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-snug">
                    Connect over Tailscale or home LAN to your own Ollama instance.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveConfig({ mode: "byok_openai" })}
                  className={`rounded-2xl border p-3 text-left transition cursor-pointer space-y-1 ${
                    config.mode === "byok_openai"
                      ? "border-emerald-400/50 bg-emerald-500/10"
                      : "border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                    <KeyRound className="h-3.5 w-3.5 text-emerald-300" />
                    Bring Your Own Key
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-snug">
                    Key stays on-device; sent straight to your OpenAI-compatible provider.
                  </p>
                </button>
              </div>

              {config.mode === "lan_ollama" && (
                <div className="space-y-2 pt-1">
                  <label className="block text-[11px] text-zinc-400">
                    Private LoveMyself LAN or Tailscale URL (e.g. https://my-mac.tailnet.ts.net)
                  </label>
                  <input
                    type="url"
                    value={config.lanUrl}
                    onChange={(e) => handleSaveConfig({ lanUrl: e.target.value })}
                    placeholder="https://my-mac.tailnet.ts.net"
                    className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-100"
                  />
                </div>
              )}

              {config.mode === "byok_openai" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-[11px] text-zinc-400">
                      API Key (stored strictly on this device)
                    </label>
                    <input
                      type="password"
                      value={config.byokApiKey}
                      onChange={(e) =>
                        handleSaveConfig({ byokApiKey: e.target.value })
                      }
                      placeholder="sk-..."
                      className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-zinc-400">
                      Base URL
                    </label>
                    <input
                      type="url"
                      value={config.byokBaseUrl}
                      onChange={(e) =>
                        handleSaveConfig({ byokBaseUrl: e.target.value })
                      }
                      className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-zinc-400">
                      Model
                    </label>
                    <input
                      type="text"
                      value={config.byokModel}
                      onChange={(e) =>
                        handleSaveConfig({ byokModel: e.target.value })
                      }
                      className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {savedNotice && (
                <div className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                  <Check className="h-3 w-3" /> Saved on this device
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          {error}
        </div>
      )}

      {/* Conversation Area */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-4 py-2">
        {messages.length === 0 ? (
          <div className="py-6 sm:py-10 space-y-6 text-center">
            <div className="space-y-2 max-w-md mx-auto">
              <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300/85">
                <Sparkles className="h-3.5 w-3.5" />
                Zero-sycophancy reflection
              </div>
              <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-snug">
                What&apos;s sitting heavy right now?
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Vent plainly or test a tricky text before you send it. Everything stays
                privately on this device.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto text-left">
              {STARTER_PROMPTS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => void sendPrompt(starter)}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] hover:border-[var(--border-strong)] p-3.5 text-xs text-zinc-200 leading-relaxed transition cursor-pointer"
                >
                  {starter}
                </button>
              ))}
            </div>

            <div className="pt-1">
              <Link
                href="/practice"
                onClick={() => sfx.tick(520)}
                className="text-xs text-zinc-400 hover:text-zinc-100 underline decoration-dotted underline-offset-4 transition"
              >
                Or rehearse one of 18 real-life text threads →
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "rounded-br-sm border border-emerald-300/20 bg-emerald-400/[0.09] text-zinc-50"
                      : "rounded-bl-sm border border-[var(--border-subtle)] bg-white/[0.035] font-serif-soft text-[15.5px] text-zinc-100"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm bg-white/[0.03] px-4 py-2.5 text-xs text-zinc-400">
                  Thinking steadily...
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Anchored Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="shrink-0 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2 flex items-end gap-2"
      >
        <textarea
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void sendPrompt(input);
            }
          }}
          placeholder="Say what's on your mind..."
          className="composer-field flex-1 bg-transparent px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 resize-none max-h-32"
        />
        <button
          type="submit"
          disabled={!input.trim() || busy}
          aria-label="Send message"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 hover:bg-white transition cursor-pointer disabled:opacity-35 disabled:cursor-default"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
