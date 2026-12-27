"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TRANSITION_CARD, TRANSITION_TAB } from "@/lib/motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  HeartHandshake,
  Lock,
  Shuffle,
  Sparkles,
  Trash2,
} from "lucide-react";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { formatPartnerLabels, type PersonalNames } from "@/lib/appSpace";
import {
  createCouplesAppreciation,
  createCouplesPassReveal,
  deleteCouplesPassReveal,
} from "@/lib/couplesStore";
import { getLocalDateKey } from "@/lib/dateUtils";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import {
  handleFormModEnter,
  useSubmitShortcutLabel,
} from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import type { CouplesDataBundle, CouplesPassRevealRecord } from "@/modules/couples/types";

interface DailyPrompt {
  id: string;
  category: string;
  text: string;
}

const PASS_REVEAL_PROMPTS: DailyPrompt[] = [
  {
    id: "small-thing-noticed",
    category: "Appreciation",
    text: "What's one small thing your partner did recently that quietly made your day easier?",
  },
  {
    id: "feel-closest",
    category: "Connection",
    text: "When in the past week did you feel closest to each other?",
  },
  {
    id: "gentle-need",
    category: "Tenderness",
    text: "What is one simple way your partner could support you this week?",
  },
  {
    id: "unspoken-weight",
    category: "Love Maps",
    text: "What's been sitting quietly in the back of your mind lately that we haven't talked much about?",
  },
  {
    id: "favorite-ritual",
    category: "Joy",
    text: "Which little everyday ritual of ours would you never want us to lose?",
  },
  {
    id: "proud-of-us",
    category: "Growth",
    text: "What's one way we handle hard moments better now than we used to?",
  },
  {
    id: "dream-weekend",
    category: "Play",
    text: "If we had a completely unscheduled Saturday together with zero chores, how would you spend it?",
  },
  {
    id: "safe-feeling",
    category: "Safety",
    text: "What helps you feel most emotionally safe when a conversation gets sensitive?",
  },
  {
    id: "admire-most",
    category: "Appreciation",
    text: "What is a quiet strength in your partner that you really admire?",
  },
  {
    id: "slow-down",
    category: "Presence",
    text: "What is one thing we could say 'no' to this month to give ourselves more breathing room?",
  },
  {
    id: "laugh-memory",
    category: "Joy",
    text: "What's a memory of us laughing together that still warms you up?",
  },
  {
    id: "repair-gift",
    category: "Repair",
    text: "After a tense moment, what tiny gesture from your partner helps your shoulders drop fastest?",
  },
  {
    id: "curious-about",
    category: "Love Maps",
    text: "What's something you're excited or curious about in your own life right now?",
  },
  {
    id: "kind-surprise",
    category: "Care",
    text: "What's a tiny, low-effort gesture that always makes you feel deeply thought of?",
  },
  {
    id: "future-season",
    category: "Shared Vision",
    text: "What's one feeling you hope defines this next season of our life together?",
  },
  {
    id: "soft-landing",
    category: "Tenderness",
    text: "When you come home drained, do you prefer quiet space, a hug, or talking it out first?",
  },
];

function getTodayPromptIndex(): number {
  const now = new Date();
  const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
  return seed % PASS_REVEAL_PROMPTS.length;
}

type Stage = "partner_a" | "handoff" | "partner_b" | "revealed";

export function PassRevealCard({
  bundle,
  names,
  onBundleChange,
}: {
  bundle: CouplesDataBundle | null;
  names: PersonalNames;
  onBundleChange: (next: CouplesDataBundle) => void;
}) {
  const labels = formatPartnerLabels(names);
  const submitShortcut = useSubmitShortcutLabel();
  const [promptIndex, setPromptIndex] = useState<number>(() => getTodayPromptIndex());
  const [stage, setStage] = useState<Stage>("partner_a");
  const [answerA, setAnswerA] = useState("");
  const [answerB, setAnswerB] = useState("");
  const [saving, setSaving] = useState(false);
  const [revealedRecord, setRevealedRecord] = useState<CouplesPassRevealRecord | null>(null);
  const [savedAppreciation, setSavedAppreciation] = useState(false);
  const [showPast, setShowPast] = useState(false);

  const revealDraft = useAutoDraft(
    "couples_pass_reveal",
    { promptIndex, stage, answerA, answerB },
    {
      enabled: stage !== "revealed",
      isEmpty: (d) => !d.answerA.trim() && !d.answerB.trim(),
    }
  );

  useEffect(() => {
    const saved = readDraft<{
      promptIndex?: number;
      stage?: Stage;
      answerA?: string;
      answerB?: string;
    }>("couples_pass_reveal");
    if (saved?.data && (saved.data.answerA?.trim() || saved.data.answerB?.trim())) {
      if (
        typeof saved.data.promptIndex === "number" &&
        saved.data.promptIndex >= 0 &&
        saved.data.promptIndex < PASS_REVEAL_PROMPTS.length
      ) {
        setPromptIndex(saved.data.promptIndex);
      }
      if (saved.data.answerA) setAnswerA(saved.data.answerA);
      if (saved.data.answerB) setAnswerB(saved.data.answerB);
      if (
        saved.data.stage === "partner_a" ||
        saved.data.stage === "handoff" ||
        saved.data.stage === "partner_b"
      ) {
        setStage(saved.data.stage);
      }
      revealDraft.markHydrated(saved.updatedAt);
    } else {
      revealDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prompt = PASS_REVEAL_PROMPTS[promptIndex];
  const pastReveals = useMemo(() => bundle?.passReveals || [], [bundle]);

  const shufflePrompt = () => {
    sfx.tick(540);
    revealDraft.clearNow();
    setPromptIndex((prev) => (prev + 1) % PASS_REVEAL_PROMPTS.length);
    setStage("partner_a");
    setAnswerA("");
    setAnswerB("");
    setRevealedRecord(null);
    setSavedAppreciation(false);
  };

  const handleSealA = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerA.trim()) return;
    sfx.tick(560);
    setStage("handoff");
  };

  const handleRevealBoth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerB.trim() || saving) return;
    setSaving(true);
    try {
      const localDate = getLocalDateKey();
      const next = await createCouplesPassReveal({
        promptId: prompt.id,
        promptText: prompt.text,
        partnerAAnswer: answerA.trim(),
        partnerBAnswer: answerB.trim(),
        entryDate: localDate,
      });
      onBundleChange(next);
      revealDraft.clearNow();
      setRevealedRecord(next.passReveals[0] ?? null);
      setStage("revealed");
      sfx.chime();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveToAppreciations = async () => {
    if (!revealedRecord || savedAppreciation) return;
    const next = await createCouplesAppreciation({
      author: "together",
      title: `Pass & Reveal: ${revealedRecord.promptText.slice(0, 72)}`,
      note: `${labels.me}: "${revealedRecord.partnerAAnswer}" · ${labels.partner}: "${revealedRecord.partnerBAnswer}"`,
      sticker: "heart",
      entryDate: revealedRecord.entryDate,
    });
    onBundleChange(next);
    setSavedAppreciation(true);
    sfx.chime();
  };

  const handleDeleteReveal = async (id: string) => {
    sfx.tick(340);
    const next = await deleteCouplesPassReveal(id);
    onBundleChange(next);
  };

  return (
    <div className="space-y-6">
      <div className="mirror-card rounded-3xl p-6 sm:p-8 space-y-6">
        {revealDraft.restoredAt && stage !== "revealed" && (
          <DraftRestoredPill
            restoredAt={revealDraft.restoredAt}
            label={
              stage === "handoff" || stage === "partner_b"
                ? `${labels.me}'s sealed answer restored`
                : "Pass & Reveal draft restored"
            }
            onDiscard={() => {
              revealDraft.clearNow();
              setStage("partner_a");
              setAnswerA("");
              setAnswerB("");
              sfx.tick(440);
            }}
          />
        )}

        {/* Prompt Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-200">
              <Eye className="h-3.5 w-3.5 text-emerald-300" />
              Pass &amp; Reveal · {prompt.category}
            </span>
          </div>
          <button
            type="button"
            onClick={shufflePrompt}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] transition cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5" /> Another prompt
          </button>
        </div>

        <h2 className="font-serif-soft text-xl sm:text-2xl text-zinc-50 leading-snug">
          &ldquo;{prompt.text}&rdquo;
        </h2>

        {/* Interactive Blind-Reveal Stage */}
        <AnimatePresence mode="wait">
          {stage === "partner_a" && (
            <motion.form
              key="stage-a"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TRANSITION_TAB}
              onSubmit={handleSealA}
              className="space-y-4 pt-1"
            >
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>
                  Step 1 of 2 · <span className="text-zinc-100 font-medium">{labels.me}&apos;s turn</span>
                </span>
                <span className="text-zinc-500">Hidden until both answer</span>
              </div>
              <textarea
                rows={3}
                value={answerA}
                onChange={(e) => setAnswerA(e.target.value)}
                onKeyDown={handleFormModEnter}
                placeholder={`Write honestly, ${labels.me} - ${labels.partner} won't see this until they answer too...`}
                className="mirror-input w-full rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 resize-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!answerA.trim()}
                  className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer disabled:opacity-45"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Seal &amp; pass to {labels.partner}
                  <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                    {submitShortcut}
                  </kbd>
                </button>
              </div>
            </motion.form>
          )}

          {stage === "handoff" && (
            <motion.div
              key="stage-handoff"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TRANSITION_TAB}
              className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.07] p-6 text-center space-y-4"
            >
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                <Lock className="h-4.5 w-4.5" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-medium text-zinc-100">
                  {labels.me}&apos;s answer is sealed privately
                </div>
                <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                  Pass the screen over to {labels.partner}. Both answers will unlock together once they reply.
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(560);
                    setStage("partner_b");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer"
                >
                  I&apos;m {labels.partner}, ready to answer
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          )}

          {stage === "partner_b" && (
            <motion.form
              key="stage-b"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TRANSITION_TAB}
              onSubmit={handleRevealBoth}
              className="space-y-4 pt-1"
            >
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>
                  Step 2 of 2 ·{" "}
                  <span className="text-zinc-100 font-medium">{labels.partner}&apos;s turn</span>
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <Check className="h-3.5 w-3.5" /> {labels.me} sealed
                </span>
              </div>
              <textarea
                rows={3}
                value={answerB}
                onChange={(e) => setAnswerB(e.target.value)}
                onKeyDown={handleFormModEnter}
                placeholder={`Your turn, ${labels.partner}...`}
                className="mirror-input w-full rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 resize-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!answerB.trim() || saving}
                  className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer disabled:opacity-45"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {saving ? "Revealing..." : "Reveal both answers"}
                  {!saving && (
                    <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                      {submitShortcut}
                    </kbd>
                  )}
                </button>
              </div>
            </motion.form>
          )}

          {stage === "revealed" && (
            <motion.div
              key="stage-revealed"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={TRANSITION_CARD}
              className="space-y-5 pt-1"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4 space-y-1.5">
                  <div className="text-xs font-medium text-emerald-300">{labels.me}</div>
                  <p className="text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
                    {revealedRecord?.partnerAAnswer ?? answerA}
                  </p>
                </div>
                <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] p-4 space-y-1.5">
                  <div className="text-xs font-medium text-amber-200">{labels.partner}</div>
                  <p className="text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
                    {revealedRecord?.partnerBAnswer ?? answerB}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSaveToAppreciations}
                  disabled={savedAppreciation}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition cursor-pointer ${
                    savedAppreciation
                      ? "border border-emerald-400/30 bg-emerald-500/12 text-emerald-200"
                      : "border border-[var(--border-strong)] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07]"
                  }`}
                >
                  {savedAppreciation ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" /> Saved to Appreciations
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Keep in Appreciations Jar
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={shufflePrompt}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.05] transition cursor-pointer"
                >
                  <Shuffle className="h-3.5 w-3.5" /> Try another prompt
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Collapsible Past Reveals */}
      {pastReveals.length > 0 && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              sfx.tick(500);
              setShowPast((p) => !p);
            }}
            className="flex items-center gap-2 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
          >
            <HeartHandshake className="h-3.5 w-3.5" />
            <span>Past Pass &amp; Reveals ({pastReveals.length})</span>
            {showPast ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <AnimatePresence>
            {showPast && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-3 overflow-hidden -mx-1 px-1 pb-1"
              >
                {pastReveals.slice(0, 12).map((item) => (
                  <div
                    key={item.id}
                    className="mirror-card rounded-2xl p-4 space-y-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-zinc-500">{item.entryDate}</div>
                        <div className="font-serif-soft text-sm text-zinc-100">
                          &ldquo;{item.promptText}&rdquo;
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteReveal(item.id)}
                        aria-label="Delete reveal"
                        className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="rounded-xl bg-white/[0.025] px-3 py-2.5 space-y-1">
                        <div className="text-[11px] font-medium text-emerald-300">
                          {labels.me}
                        </div>
                        <p className="text-zinc-300 leading-relaxed">{item.partnerAAnswer}</p>
                      </div>
                      <div className="rounded-xl bg-white/[0.025] px-3 py-2.5 space-y-1">
                        <div className="text-[11px] font-medium text-amber-200">
                          {labels.partner}
                        </div>
                        <p className="text-zinc-300 leading-relaxed">{item.partnerBAnswer}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
