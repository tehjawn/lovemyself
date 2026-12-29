"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUp,
  Check,
  Copy,
  FileSearch,
  KeyRound,
  Laptop,
  Loader2,
  MessageCircleHeart,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Wifi,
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

type TalkTab = "chat" | "draft";

interface DraftCheckFlag {
  label: string;
  note: string;
}

interface DraftCheckResult {
  verdict: "hold" | "trim" | "steady" | "crisis";
  headline: string;
  summary: string;
  flags: DraftCheckFlag[];
  suggestedRewrite: string | null;
  holdRecommendation?: string;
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

const SAMPLE_DRAFTS: Array<{
  label: string;
  incoming: string;
  draft: string;
}> = [
  {
    label: "Space loophole",
    incoming: "Hey, I'm really drained and just need some space tonight.",
    draft:
      "I totally understand you need space, however I just wanted to quickly clarify if we are still okay or if you're mad at me?",
  },
  {
    label: "Defensive wall",
    incoming: "Did you forget to send the notes before the meeting?",
    draft:
      "You always jump straight to blaming me! Literally my whole morning blew up because nobody updated the doc and I was trying to fix three other things.",
  },
  {
    label: "Over-apologizing",
    incoming: "No worries about rescheduling Sunday.",
    draft:
      "I am so so sorry again, I feel like the worst friend ever, please don't be mad at me!! I can still try to swing by if you want?",
  },
];

/** Built-in zero-sycophancy offline reflection responder (no cloud, no Ollama required) */
function buildOfflineGuidedReply(input: string, turnCount: number): string {
  const lower = input.toLowerCase();

  if (
    /\b(suicide|kill myself|end my life|hurt myself|self[- ]harm|don'?t want to live)\b/.test(
      lower
    )
  ) {
    return "I'm really glad you said this out loud. Please reach out to real human support right now: call or text 988 (US & Canada) to connect free and confidentially with someone trained to sit with you through this, or reach out to a trusted person nearby.";
  }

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

  if (turnCount === 0) {
    return "Take a beat with that. Before deciding what to say or do next, what feels most true underneath it right now - hurt, pressure, wanting closeness, or needing breathing room?";
  }
  if (turnCount === 1) {
    return "Thanks for naming that plainly. If you responded from your steadiest self tomorrow morning instead of today's urgency, what's the simplest, most honest one-line move?";
  }
  return "That sounds clear and grounded. Notice how different it feels to choose a steady response on purpose rather than reacting on autopilot. Whenever you want live AI back-and-forth on your phone, you can also connect your Mac's local Ollama or your own API key in the top-right settings icon.";
}

/** 100% offline zero-sycophancy draft text reality checker */
function analyzeDraftText(incoming: string, draft: string): DraftCheckResult {
  const combinedLower = `${incoming} ${draft}`.toLowerCase();
  const draftLower = draft.toLowerCase();
  const words = draft.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  if (
    /\b(suicide|kill myself|end my life|hurt myself|self[- ]harm|don'?t want to live)\b/.test(
      combinedLower
    )
  ) {
    return {
      verdict: "crisis",
      headline: "Pause and reach real human support",
      summary:
        "You don't have to carry this alone. Call or text 988 (US & Canada) free and confidentially right now, or reach out to someone you trust nearby.",
      flags: [],
      suggestedRewrite: null,
    };
  }

  const flags: DraftCheckFlag[] = [];
  const spaceContext =
    /\b(need(s|ed)? space|some space|be alone|time alone|distance|need a break|step back|leave me alone|quiet night|drained)\b/.test(
      combinedLower
    );
  const loopholePush =
    /\b(however|but |just wanted|real quick|quickly|clarify|still okay|are we okay|are we good|mad at me|check in|talk tonight|quick call|explain)\b/.test(
      draftLower
    ) || draft.includes("?");

  const hasBlameEscalation =
    /\b(you always|you never|your fault|you made me|why can'?t you|stop acting|you literally|blame me)\b/.test(
      draftLower
    ) ||
    /\b[A-Z]{4,}\b/.test(draft) ||
    (draft.match(/!/g)?.length ?? 0) >= 2;

  const hasPassiveAggressive =
    /\b(whatever|must be nice|guess i'?ll just|thanks for nothing|if you actually|don'?t worry about it|believe it when i see it|cool, thanks|fine\.)\b/.test(
      draftLower
    );

  const hasOverApology =
    /\b(so+ sorry|worst (friend|partner|person)|hate myself|please don'?t be mad|forgive me|sorry again|i ruined|so bad)\b/.test(
      draftLower
    );

  const hasJadeWall =
    wordCount > 42 ||
    (/\b(because|literally|the reason|i only|just to be clear)\b/.test(
      draftLower
    ) &&
      wordCount > 24);

  if (spaceContext && loopholePush) {
    flags.push({
      label: "Space-boundary loophole",
      note: "This asks them to reassure you or reply right after they asked for space. Even polite 'just checking' questions undo the space.",
    });
  }

  if (hasBlameEscalation) {
    flags.push({
      label: "Heat or blame language",
      note: "Words like 'always/never', all-caps, or stacked exclamation marks trigger defensiveness and pull the thread off the real issue.",
    });
  }

  if (hasPassiveAggressive) {
    flags.push({
      label: "Indirect jab",
      note: "Sarcasm protects pride for five seconds but usually starts a second argument about tone instead of solving the problem.",
    });
  }

  if (hasOverApology) {
    flags.push({
      label: "Over-apologizing",
      note: "Self-blame puts pressure on the other person to drop their own feelings and comfort you.",
    });
  }

  if (hasJadeWall) {
    flags.push({
      label: `Long explanation (${wordCount} words)`,
      note: "Over-explaining (JADE: Justify, Argue, Defend, Explain) gives anxiety the keyboard. One or two plain sentences land much stronger.",
    });
  }

  if (spaceContext && loopholePush) {
    return {
      verdict: "hold",
      headline: "Hold this text for 24 hours",
      summary:
        "When someone asks for space, the steadiest move is usually sending nothing. If you haven't acknowledged their message yet, keep it to one pressure-free line with zero questions.",
      flags,
      holdRecommendation: "Best move: Send nothing today and let the silence breathe.",
      suggestedRewrite:
        "Got it. Take the space you need, no rush to reply. Talk when you're ready.",
    };
  }

  if (hasBlameEscalation) {
    return {
      verdict: "hold",
      headline: "Cool this down before hitting send",
      summary:
        "Sending this right now will almost certainly turn the thread into a fight about tone. Strip out the heat and name one plain fact or request.",
      flags,
      suggestedRewrite:
        "This feels tense over text and I don't want us talking past each other. Let's pause and sort it out calmly later.",
    };
  }

  if (hasPassiveAggressive) {
    return {
      verdict: "trim",
      headline: "Say the real need plainly",
      summary:
        "Drop the sideways sting and ask cleanly for what you actually want or accept the answer at face value.",
      flags,
      suggestedRewrite:
        "No problem. Let's touch base later when we both have a clear moment.",
    };
  }

  if (hasOverApology) {
    return {
      verdict: "trim",
      headline: "One clean line beats over-apologizing",
      summary:
        "Own your part once without piling on guilt or asking them to reassure you.",
      flags,
      suggestedRewrite:
        "Thanks for being understanding about that. Looking forward to catching up next time.",
    };
  }

  if (hasJadeWall) {
    const firstSentence =
      draft
        .trim()
        .split(/(?<=[.!?])\s+/)
        .slice(0, 2)
        .join(" ")
        .trim() || draft.trim();
    return {
      verdict: "trim",
      headline: "Trim the extra explanation",
      summary:
        "Your core point is likely solid, but the extra justification weakens it. Keep only the plain answer and leave room to breathe.",
      flags,
      suggestedRewrite:
        firstSentence.length < draft.trim().length
          ? firstSentence
          : "I can't swing that right now, thanks for understanding.",
    };
  }

  return {
    verdict: "steady",
    headline: "Clean and steady to send",
    summary:
      "No boundary loopholes, blame traps, or over-explaining spotted. It reads concise, direct, and grounded.",
    flags: [],
    suggestedRewrite: null,
  };
}

/** Detect if the user entered a native Ollama endpoint vs a LoveMyself Next.js server */
function isLikelyNativeOllamaUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes(":11434") ||
    lower.endsWith("/v1") ||
    lower.includes("/api/chat")
  );
}

/** Call native Ollama via OpenAI-compatible /v1/chat/completions or fallback /api/chat */
async function callNativeOllama(
  baseUrl: string,
  model: string,
  history: Array<{ role: "user" | "assistant"; content: string }>
): Promise<string> {
  const cleanBase = baseUrl
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/v1$/i, "")
    .replace(/\/api\/chat$/i, "");

  const fullMessages = [
    { role: "system" as const, content: ZERO_SYCOPHANCY_SYSTEM_PROMPT },
    ...history.slice(-12),
  ];

  // Try Ollama OpenAI-compatible endpoint first
  const openAiRes = await fetch(`${cleanBase}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: model.trim() || "qwen2.5:14b",
      temperature: 0.5,
      stream: false,
      messages: fullMessages,
    }),
  });

  if (openAiRes.ok) {
    const data = await openAiRes.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (content) return content;
  }

  // Fallback to native Ollama /api/chat
  const chatRes = await fetch(`${cleanBase}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: model.trim() || "qwen2.5:14b",
      stream: false,
      messages: fullMessages,
    }),
  });

  if (!chatRes.ok) {
    throw new Error(`Ollama returned ${chatRes.status}`);
  }
  const chatData = await chatRes.json();
  return chatData?.message?.content?.trim() || "";
}

export function WebMobileTalkStage() {
  const [activeTab, setActiveTab] = useState<TalkTab>("chat");
  const [messages, setMessages] = useState<WebTalkMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<MobileTalkConfig>(() =>
    getMobileTalkConfig()
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Connection tester state for Your Local Mac
  const [testingConn, setTestingConn] = useState(false);
  const [connStatus, setConnStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Check a Draft state (100% offline)
  const [draftIncoming, setDraftIncoming] = useState("");
  const [draftReply, setDraftReply] = useState("");
  const [draftResult, setDraftResult] = useState<DraftCheckResult | null>(null);
  const [copiedRewrite, setCopiedRewrite] = useState(false);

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
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(messages.slice(-40))
      );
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
        const compactHistory = nextHistory.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        if (isLikelyNativeOllamaUrl(base)) {
          replyText = await callNativeOllama(
            base,
            config.lanModel,
            compactHistory
          );
        } else {
          // Try LoveMyself /api/talk first; if 404, gracefully try native Ollama
          const res = await fetch(`${base}/api/talk`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: trimmed,
              history: compactHistory,
            }),
          });

          if (res.status === 404) {
            replyText = await callNativeOllama(
              base,
              config.lanModel,
              compactHistory
            );
          } else {
            if (!res.ok) {
              throw new Error(`Local endpoint returned ${res.status}`);
            }
            const contentType = res.headers.get("content-type") || "";
            if (contentType.includes("application/json")) {
              const data = await res.json();
              replyText = data.reply || data.message || "";
            } else {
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
          }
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
          throw new Error(
            `Provider returned ${res.status} - check your key or model.`
          );
        }
        const data = await res.json();
        replyText = data?.choices?.[0]?.message?.content?.trim() || "";
      } else {
        await new Promise((r) => setTimeout(r, 320));
        const assistantCount = messages.filter(
          (m) => m.role === "assistant"
        ).length;
        replyText = buildOfflineGuidedReply(trimmed, assistantCount);
      }

      if (!replyText) {
        const assistantCount = messages.filter(
          (m) => m.role === "assistant"
        ).length;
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
        err instanceof Error
          ? err.message
          : "Could not reach your AI endpoint.";
      setError(`${msg} Falling back to built-in offline guidance.`);
      const assistantCount = messages.filter(
        (m) => m.role === "assistant"
      ).length;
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
    setConnStatus(null);
    setSavedNotice(true);
    sfx.tick(580);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleTestLanConnection = async () => {
    const raw = config.lanUrl.trim().replace(/\/+$/, "");
    if (!raw) {
      setConnStatus({
        ok: false,
        message: "Enter your Mac's Tailscale or LAN URL first.",
      });
      return;
    }

    setTestingConn(true);
    setConnStatus(null);
    sfx.tick(540);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const cleanBase = raw
        .replace(/\/v1$/i, "")
        .replace(/\/api\/chat$/i, "");

      if (isLikelyNativeOllamaUrl(raw)) {
        const res = await fetch(`${cleanBase}/api/tags`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const count = Array.isArray(data?.models) ? data.models.length : 0;
        setConnStatus({
          ok: true,
          message: `Connected to Ollama (${count} local model${count === 1 ? "" : "s"} available).`,
        });
      } else {
        // Probe LoveMyself /api/health first, fallback to Ollama /api/tags
        let ok = false;
        try {
          const healthRes = await fetch(`${cleanBase}/api/health`, {
            signal: controller.signal,
          });
          if (healthRes.ok) {
            setConnStatus({
              ok: true,
              message: "Connected to your LoveMyself server.",
            });
            ok = true;
          }
        } catch {
          // try Ollama probe next
        }

        if (!ok) {
          const tagsRes = await fetch(`${cleanBase}/api/tags`, {
            signal: controller.signal,
          });
          if (!tagsRes.ok) throw new Error(`HTTP ${tagsRes.status}`);
          const data = await tagsRes.json();
          const count = Array.isArray(data?.models) ? data.models.length : 0;
          setConnStatus({
            ok: true,
            message: `Connected to Ollama (${count} model${count === 1 ? "" : "s"} ready).`,
          });
        }
      }
      sfx.chime();
    } catch (err) {
      const isHttpsPage =
        typeof window !== "undefined" &&
        window.location.protocol === "https:" &&
        raw.startsWith("http://");
      const detail = isHttpsPage
        ? "Blocked by browser HTTPS security. Use an HTTPS Tailscale URL (e.g. https://my-mac.tailnet.ts.net)."
        : err instanceof Error && err.name === "AbortError"
          ? "Timed out after 5s. Make sure your Mac is awake and reachable."
          : "Could not reach that URL. Check CORS (OLLAMA_ORIGINS=*) or your Tailscale address.";
      setConnStatus({ ok: false, message: detail });
    } finally {
      clearTimeout(timer);
      setTestingConn(false);
    }
  };

  const handleRunDraftCheck = () => {
    if (!draftReply.trim()) return;
    sfx.tick(580);
    setCopiedRewrite(false);
    setDraftResult(analyzeDraftText(draftIncoming, draftReply));
  };

  const handleCopyRewrite = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRewrite(true);
      sfx.chime();
      setTimeout(() => setCopiedRewrite(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const modeBadgeLabel =
    config.mode === "lan_ollama" && config.lanUrl
      ? "Local Mac AI"
      : config.mode === "byok_openai" && config.byokApiKey
        ? `BYOK · ${config.byokModel}`
        : "Built-in Offline";

  const showMixedContentTip =
    typeof window !== "undefined" &&
    window.location.protocol === "https:" &&
    config.lanUrl.trim().startsWith("http://");

  return (
    <div className="max-w-3xl mx-auto flex flex-col min-h-[calc(100dvh-10rem)] sm:min-h-[calc(100dvh-7rem)] space-y-4">
      {/* Compact Header - never clips the 988 clinical safety note */}
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-400/25 bg-emerald-500/10 text-emerald-300 shrink-0 mt-0.5">
            <MessageCircleHeart className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif-soft text-xl text-zinc-50 leading-none">
                Talk
              </h1>
              <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-0.5 text-[10.5px] text-zinc-400">
                {modeBadgeLabel}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 mt-1 leading-snug">
              Private reflection · Not therapy or crisis care (988)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeTab === "chat" && messages.length > 0 && (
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

      {/* Mode Switcher: Reflect Chat | Check a Draft Text (100% Offline) */}
      <div
        role="tablist"
        aria-label="Talk tools"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "chat"}
          onClick={() => {
            sfx.tick(500);
            setActiveTab("chat");
          }}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition cursor-pointer ${
            activeTab === "chat"
              ? "bg-zinc-100 text-zinc-950"
              : "text-zinc-400 hover:text-zinc-100"
          }`}
        >
          <MessageCircleHeart className="h-3.5 w-3.5" />
          Reflect Chat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "draft"}
          onClick={() => {
            sfx.tick(540);
            setActiveTab("draft");
          }}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition cursor-pointer ${
            activeTab === "draft"
              ? "bg-zinc-100 text-zinc-950"
              : "text-zinc-400 hover:text-zinc-100"
          }`}
        >
          <FileSearch className="h-3.5 w-3.5" />
          Check a Draft
        </button>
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
                    Connect to LoveMyself or native Ollama over Tailscale or LAN.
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
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="block text-[11px] text-zinc-400">
                        LoveMyself or Ollama URL (Tailscale HTTPS recommended)
                      </label>
                      <input
                        type="url"
                        value={config.lanUrl}
                        onChange={(e) =>
                          handleSaveConfig({ lanUrl: e.target.value })
                        }
                        placeholder="https://my-mac.tailnet.ts.net"
                        className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] text-zinc-400">
                        Ollama model
                      </label>
                      <input
                        type="text"
                        value={config.lanModel}
                        onChange={(e) =>
                          handleSaveConfig({ lanModel: e.target.value })
                        }
                        placeholder="qwen2.5:14b"
                        className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  {showMixedContentTip && (
                    <p className="text-[11px] text-amber-300/90 leading-snug">
                      Note: Because this page uses HTTPS, mobile browsers block plain{" "}
                      <code>http://</code> LAN addresses. Use a Tailscale HTTPS URL (e.g.{" "}
                      <code>https://my-mac.tailnet.ts.net</code>).
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleTestLanConnection()}
                      disabled={testingConn}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-3.5 py-1.5 text-xs text-zinc-100 transition cursor-pointer disabled:opacity-50"
                    >
                      {testingConn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wifi className="h-3.5 w-3.5 text-emerald-300" />
                      )}
                      Test connection
                    </button>
                    {connStatus && (
                      <span
                        className={`text-[11px] leading-snug ${
                          connStatus.ok ? "text-emerald-300" : "text-amber-300"
                        }`}
                      >
                        {connStatus.message}
                      </span>
                    )}
                  </div>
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

      {/* TAB 2: 100% Offline Draft Text Reality-Check */}
      {activeTab === "draft" ? (
        <div className="flex-1 space-y-4">
          <div className="mirror-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300/90">
                <ShieldCheck className="h-3.5 w-3.5" />
                100% offline · Never leaves your phone
              </div>
              <h2 className="font-serif-soft text-xl text-zinc-50 leading-snug">
                Reality-check a text before you hit send
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Paste a tricky draft to spot space-boundary loopholes, defensive
                heat, passive-aggressive jabs, or over-explaining.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-500 mr-1">Try an example:</span>
              {SAMPLE_DRAFTS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    sfx.tick(520);
                    setDraftIncoming(s.incoming);
                    setDraftReply(s.draft);
                    setDraftResult(analyzeDraftText(s.incoming, s.draft));
                    setCopiedRewrite(false);
                  }}
                  className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-2.5 py-1 text-[11px] text-zinc-300 transition cursor-pointer"
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="draft-incoming"
                  className="block text-[11px] text-zinc-400"
                >
                  What they sent (optional)
                </label>
                <input
                  id="draft-incoming"
                  type="text"
                  value={draftIncoming}
                  onChange={(e) => setDraftIncoming(e.target.value)}
                  placeholder="e.g. Hey, I'm drained and need some space tonight."
                  className="mirror-input w-full rounded-xl px-3.5 py-2.5 text-xs text-zinc-100"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="draft-reply"
                  className="block text-[11px] text-zinc-400"
                >
                  What you&apos;re tempted to text back
                </label>
                <textarea
                  id="draft-reply"
                  rows={3}
                  value={draftReply}
                  onChange={(e) => setDraftReply(e.target.value)}
                  placeholder="Type or paste your unsent draft here..."
                  className="mirror-input w-full rounded-2xl px-3.5 py-2.5 text-sm text-zinc-100 resize-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleRunDraftCheck}
                  disabled={!draftReply.trim()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-35 disabled:cursor-default"
                >
                  <FileSearch className="h-3.5 w-3.5" />
                  Check this draft
                </button>
                {(draftIncoming || draftReply || draftResult) && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.tick(460);
                      setDraftIncoming("");
                      setDraftReply("");
                      setDraftResult(null);
                    }}
                    className="text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {draftResult && (
              <motion.div
                key={draftResult.headline}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE_PEACE }}
                className={`rounded-3xl border p-4 sm:p-5 space-y-4 ${
                  draftResult.verdict === "steady"
                    ? "border-emerald-400/35 bg-emerald-500/[0.07]"
                    : draftResult.verdict === "crisis"
                      ? "border-rose-400/45 bg-rose-500/10"
                      : "border-amber-400/35 bg-amber-500/[0.07]"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-medium text-zinc-50">
                    {draftResult.verdict === "steady" ? (
                      <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
                    )}
                    {draftResult.headline}
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {draftResult.summary}
                  </p>
                </div>

                {draftResult.flags.length > 0 && (
                  <div className="space-y-2">
                    {draftResult.flags.map((f) => (
                      <div
                        key={f.label}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-black/20 px-3.5 py-2.5 space-y-0.5"
                      >
                        <div className="text-xs font-medium text-zinc-100">
                          {f.label}
                        </div>
                        <p className="text-[11.5px] text-zinc-400 leading-relaxed">
                          {f.note}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {draftResult.holdRecommendation && (
                  <div className="rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3.5 py-2.5 text-xs font-medium text-amber-200">
                    {draftResult.holdRecommendation}
                  </div>
                )}

                {draftResult.suggestedRewrite && (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.04] p-3.5 space-y-2.5">
                    <div className="text-[10.5px] uppercase tracking-[0.14em] text-zinc-400">
                      Calmer alternative
                    </div>
                    <p className="font-serif-soft text-[15px] text-zinc-100 leading-relaxed">
                      &ldquo;{draftResult.suggestedRewrite}&rdquo;
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyRewrite(draftResult.suggestedRewrite!)
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.05] hover:bg-white/[0.1] px-3.5 py-1.5 text-xs text-zinc-100 transition cursor-pointer"
                      >
                        {copiedRewrite ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-zinc-300" />
                            Copy calmer rewrite
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const prompt = draftIncoming
                            ? `They texted: "${draftIncoming}" - I was tempted to reply: "${draftReply}". Help me stay steady.`
                            : `I'm tempted to send this text: "${draftReply}". Help me think it through.`;
                          setActiveTab("chat");
                          void sendPrompt(prompt);
                        }}
                        className="text-xs text-zinc-400 hover:text-zinc-100 underline decoration-dotted underline-offset-4 transition cursor-pointer"
                      >
                        Talk this through →
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <>
          {error && (
            <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              {error}
            </div>
          )}

          {/* Conversation Area */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-4 py-2">
            {messages.length === 0 ? (
              <div className="py-5 sm:py-8 space-y-6 text-center">
                <div className="space-y-2 max-w-md mx-auto">
                  <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300/85">
                    <Sparkles className="h-3.5 w-3.5" />
                    Zero-sycophancy reflection
                  </div>
                  <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-snug">
                    What&apos;s sitting heavy right now?
                  </h2>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Vent plainly or switch to{" "}
                    <button
                      type="button"
                      onClick={() => setActiveTab("draft")}
                      className="text-zinc-200 underline decoration-dotted underline-offset-4 cursor-pointer"
                    >
                      Check a Draft
                    </button>{" "}
                    before hitting send. Everything stays privately on this device.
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
        </>
      )}
    </div>
  );
}
