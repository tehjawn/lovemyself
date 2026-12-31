"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  Copy,
  FileSearch,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";

export interface DraftCheckFlag {
  label: string;
  note: string;
}

export interface DraftCheckResult {
  verdict: "hold" | "trim" | "steady" | "crisis" | "safety";
  headline: string;
  summary: string;
  flags: DraftCheckFlag[];
  suggestedRewrite: string | null;
  holdRecommendation?: string;
}

export const CRISIS_REGEX =
  /\b(suicide|suicidal|kill myself|end my life|hurt myself|self[- ]harm|don'?t want to live|better off without me|wish i wouldn'?t wake up|don'?t want to wake up|want to disappear forever|can'?t go on living|no reason to live)\b/i;

export const IPV_SAFETY_REGEX =
  /\b(hits? me|hit me|slapped me|choked me|strangled me|pushed me|shoved me|threatens? me|threatened me|afraid of (him|her|them)|scared of (him|her|them)|scared for my safety|unsafe at home|won'?t let me leave|takes? my phone|tracks? my phone|controls? my money|throws? things at me|breaks? things when angry|physically hurt(s|ing)? me)\b/i;

export const SAMPLE_DRAFTS: Array<{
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

/** 100% offline zero-sycophancy draft text reality checker */
export function analyzeDraftText(
  incoming: string,
  draft: string
): DraftCheckResult {
  const combinedLower = `${incoming} ${draft}`.toLowerCase();
  const draftLower = draft.toLowerCase();
  const words = draft.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  if (CRISIS_REGEX.test(combinedLower)) {
    return {
      verdict: "crisis",
      headline: "Pause and reach real human support",
      summary:
        "You don't have to carry this alone. Call or text 988 (US & Canada) free and confidentially 24/7, visit findahelpline.com for free worldwide helplines, or reach out to someone you trust nearby.",
      flags: [],
      suggestedRewrite: null,
    };
  }

  if (IPV_SAFETY_REGEX.test(combinedLower)) {
    return {
      verdict: "safety",
      headline: "Prioritize your physical safety first",
      summary:
        "This doesn't sound like an ordinary communication disagreement - please don't pressure yourself to 'stay calm and de-escalate' if someone is threatening, hurting, or controlling you. Call 800-799-7233 or text START to 88788 (US National Domestic Violence Hotline, 24/7), or visit findahelpline.com outside the US.",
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
    wordCount > 45 ||
    (/\b(literally|the reason is|i only did|just to be clear|you have to understand)\b/.test(
      draftLower
    ) &&
      wordCount > 28);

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
      holdRecommendation:
        "Best move: Send nothing today and let the silence breathe.",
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

interface DraftCheckerPanelProps {
  onTalkThrough?: (prompt: string) => void;
  className?: string;
}

export function DraftCheckerPanel({
  onTalkThrough,
  className = "",
}: DraftCheckerPanelProps) {
  const [draftIncoming, setDraftIncoming] = useState("");
  const [draftReply, setDraftReply] = useState("");
  const [draftResult, setDraftResult] = useState<DraftCheckResult | null>(null);
  const [draftCheckSeq, setDraftCheckSeq] = useState(0);
  const [draftCheckedFlash, setDraftCheckedFlash] = useState(false);
  const [activeSampleLabel, setActiveSampleLabel] = useState<string | null>(null);
  const [copiedRewrite, setCopiedRewrite] = useState(false);

  const draftReplyRef = useRef<HTMLTextAreaElement | null>(null);
  const draftResultRef = useRef<HTMLDivElement | null>(null);
  const draftFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (draftFlashTimerRef.current) clearTimeout(draftFlashTimerRef.current);
    };
  }, []);

  const runDraftCheck = (incomingText: string, replyText: string) => {
    if (!replyText.trim()) return;
    const result = analyzeDraftText(incomingText, replyText);
    setCopiedRewrite(false);
    setDraftResult(result);
    setDraftCheckSeq((n) => n + 1);
    setDraftCheckedFlash(true);
    if (draftFlashTimerRef.current) clearTimeout(draftFlashTimerRef.current);
    draftFlashTimerRef.current = setTimeout(() => {
      setDraftCheckedFlash(false);
    }, 1700);

    if (result.verdict === "steady") {
      sfx.chime();
    } else {
      sfx.tick(580);
    }

    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(8);
      } catch {
        // ignore
      }
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        draftResultRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    });
  };

  const handleRunDraftCheck = () => {
    if (!draftReply.trim()) {
      sfx.tick(340);
      draftReplyRef.current?.focus();
      showCalmToast({
        message: "Paste or type a draft first to check it",
        tone: "calm",
        durationMs: 2600,
      });
      return;
    }
    runDraftCheck(draftIncoming, draftReply);
  };

  const handleCopyRewrite = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRewrite(true);
      sfx.chime();
      showCalmToast({
        message: "Calmer rewrite copied",
        tone: "sage",
        durationMs: 2600,
      });
      setTimeout(() => setCopiedRewrite(false), 2000);
    } catch {
      showCalmToast({
        message: "Could not access clipboard on this device",
        tone: "amber",
        durationMs: 3000,
      });
    }
  };

  return (
    <div className={`space-y-4 ${className}`}>
      <div className="mirror-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300/90">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% offline · Never leaves your device
          </div>
          <h2 className="font-serif-soft text-xl text-zinc-50 leading-snug">
            Reality-check a text before you hit send
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Paste a tricky draft to spot boundary pressure, defensive heat,
            subtle jabs, or over-explaining.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-zinc-500 mr-1">
            Try an example:
          </span>
          {SAMPLE_DRAFTS.map((s) => {
            const isSelected = activeSampleLabel === s.label;
            return (
              <button
                key={s.label}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setActiveSampleLabel(s.label);
                  setDraftIncoming(s.incoming);
                  setDraftReply(s.draft);
                  runDraftCheck(s.incoming, s.draft);
                }}
                className={`rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                  isSelected
                    ? "border-[var(--border-strong)] bg-white/[0.12] text-zinc-50"
                    : "border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] text-zinc-300"
                }`}
              >
                {s.label}
              </button>
            );
          })}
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
              onChange={(e) => {
                setDraftIncoming(e.target.value);
                setActiveSampleLabel(null);
                setDraftCheckedFlash(false);
              }}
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
              ref={draftReplyRef}
              id="draft-reply"
              rows={3}
              value={draftReply}
              onChange={(e) => {
                setDraftReply(e.target.value);
                setActiveSampleLabel(null);
                setDraftCheckedFlash(false);
              }}
              placeholder="Type or paste your unsent draft here..."
              className="mirror-input w-full rounded-2xl px-3.5 py-2.5 text-sm text-zinc-100 resize-none"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleRunDraftCheck}
              aria-disabled={!draftReply.trim()}
              className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium transition cursor-pointer ${
                !draftReply.trim()
                  ? "bg-zinc-100/40 text-zinc-950/75"
                  : draftCheckedFlash
                    ? "bg-emerald-200 text-zinc-950"
                    : "bg-zinc-100 text-zinc-950 hover:bg-white"
              }`}
            >
              {draftCheckedFlash ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Checked · See below
                </>
              ) : (
                <>
                  <FileSearch className="h-3.5 w-3.5" />
                  {draftResult ? "Check again" : "Check this draft"}
                </>
              )}
            </button>
            {(draftIncoming || draftReply || draftResult) && (
              <button
                type="button"
                onClick={() => {
                  sfx.tick(460);
                  setDraftIncoming("");
                  setDraftReply("");
                  setDraftResult(null);
                  setActiveSampleLabel(null);
                  setDraftCheckedFlash(false);
                  showCalmToast({
                    message: "Draft cleared",
                    tone: "calm",
                    durationMs: 2200,
                  });
                }}
                className="text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      <div ref={draftResultRef} className="scroll-mt-20">
        <AnimatePresence mode="wait">
          {draftResult && (
            <motion.div
              key={`${draftCheckSeq}-${draftResult.headline}`}
              initial={{ opacity: 0, y: 10, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: EASE_PEACE }}
              role="status"
              aria-live="polite"
              className={`rounded-3xl border p-4 sm:p-5 space-y-4 ${
                draftResult.verdict === "steady"
                  ? "border-emerald-400/35 bg-emerald-500/[0.07]"
                  : draftResult.verdict === "crisis" ||
                      draftResult.verdict === "safety"
                    ? "border-rose-400/45 bg-rose-500/10"
                    : "border-amber-400/35 bg-amber-500/[0.07]"
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-medium text-zinc-50">
                  {draftResult.verdict === "steady" ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
                  ) : draftResult.verdict === "crisis" ||
                    draftResult.verdict === "safety" ? (
                    <ShieldAlert className="h-4 w-4 text-rose-300 shrink-0" />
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
                    {onTalkThrough && (
                      <button
                        type="button"
                        onClick={() => {
                          const prompt = draftIncoming
                            ? `They texted: "${draftIncoming}" - I was tempted to reply: "${draftReply}". Help me stay steady.`
                            : `I'm tempted to send this text: "${draftReply}". Help me think it through.`;
                          onTalkThrough(prompt);
                        }}
                        className="text-xs text-zinc-400 hover:text-zinc-100 underline decoration-dotted underline-offset-4 transition cursor-pointer"
                      >
                        Talk this through →
                      </button>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
