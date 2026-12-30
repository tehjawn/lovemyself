"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  HeartHandshake,
  RotateCcw,
  Shuffle,
  Sparkles,
} from "lucide-react";
import {
  formatPartnerLabels,
  getPersonalNames,
  subscribeActiveCouplesSpaceId,
  subscribePersonalNames,
  type PersonalNames,
} from "@/lib/appSpace";
import { getWorkspacePrefs, subscribeWorkspacePrefs } from "@/lib/workspacePrefs";
import {
  loadCouplesData,
  recordCouplesPractice,
  updateCouplesPracticeFeeling,
} from "@/lib/couplesStore";
import { sfx } from "@/lib/sfx";
import type { CouplesPillarId } from "@/modules/couples/pillars";
import type { CouplesPracticeRecord } from "@/modules/couples/types";

interface CouplesChoice {
  label: string;
  points: 100 | 50 | 0;
  reaction: string;
  insight: string;
}

interface CouplesScenario {
  id: string;
  title: string;
  pillar: CouplesPillarId;
  pillarLabel: string;
  hook: string;
  turns: {
    context: string;
    line: string;
    choices: CouplesChoice[];
  }[];
}

const COUPLES_SCENARIOS: CouplesScenario[] = [
  {
    id: "us-bid",
    title: "Turning Toward a Quiet Bid",
    pillar: "appreciation",
    pillarLabel: "Warmth",
    hook: "One of you looks up from a tired evening to share something small.",
    turns: [
      {
        context: "You're both unwinding on the couch with phones in hand.",
        line: "\"Hey, look at this funny photo from earlier today...\"",
        choices: [
          {
            label: "Set the phone down, look over, and ask about the moment.",
            points: 100,
            reaction: "Their shoulders soften and they lean closer to tell you the story.",
            insight: "Small bids are how everyday warmth stays alive.",
          },
          {
            label: "Glance quickly while still scrolling and say 'nice'.",
            points: 50,
            reaction: "They smile faintly and tuck their phone away.",
            insight: "Half-attention keeps peace, but full presence builds closeness.",
          },
          {
            label: "Stay focused on your screen and say 'give me a second'.",
            points: 0,
            reaction: "They go quiet and stop sharing for the rest of the evening.",
            insight: "Missed small bids slowly accumulate into distance.",
          },
        ],
      },
      {
        context: "They mention they've been feeling stretched thin at work this week.",
        line: "\"I just feel like I've been running on fumes since Tuesday.\"",
        choices: [
          {
            label: "\"That sounds exhausting. Do you want to vent or want me to take dinner off your plate?\"",
            points: 100,
            reaction: "They exhale and say just feeling noticed already helps.",
            insight: "Validating first and offering choice honors both care and autonomy.",
          },
          {
            label: "\"You should really start telling your boss no.\"",
            points: 50,
            reaction: "They nod politely, though the warm moment cools slightly.",
            insight: "Unsolicited fixing can accidentally feel like pressure.",
          },
          {
            label: "\"Tell me about it - my week has been brutal too.\"",
            points: 0,
            reaction: "The conversation shifts away before they felt heard.",
            insight: "Holding space for one person at a time lets both feel seen.",
          },
        ],
      },
    ],
  },
  {
    id: "us-pause",
    title: "Calling a Clean Pause Mid-Friction",
    pillar: "repair",
    pillarLabel: "Repair",
    hook: "Voices are starting to tighten over a late-evening misunderstanding.",
    turns: [
      {
        context: "It's 9:30 PM and a simple scheduling mix-up is getting heated.",
        line: "\"I feel like I told you about Friday three times already!\"",
        choices: [
          {
            label: "\"I hear how frustrated you are, and I'm getting tense too. Can we take 15 minutes and come back calmer?\"",
            points: 100,
            reaction: "They hesitate for a beat, then agree to take a breather.",
            insight: "Naming your own tension plus a return time keeps a pause safe.",
          },
          {
            label: "Go silent and walk into the other room without saying when you'll return.",
            points: 0,
            reaction: "They feel shut out and anxiety spikes while waiting.",
            insight: "Unannounced exits feel like abandonment; time-boxed pauses feel safe.",
          },
          {
            label: "\"I didn't forget on purpose, stop acting like I don't care.\"",
            points: 0,
            reaction: "Both voices rise and the original schedule issue gets buried.",
            insight: "Defending intent before acknowledging impact keeps loops spinning.",
          },
        ],
      },
      {
        context: "Fifteen minutes later, you both come back into the kitchen.",
        line: "\"Okay... I'm calmer now. Sorry my voice got sharp.\"",
        choices: [
          {
            label: "\"Thank you for coming back. I'm sorry I missed Friday on my calendar - let's sync our week together.\"",
            points: 100,
            reaction: "Warmth returns quickly and you sort Friday out in two minutes.",
            insight: "Clean accountability without a 'but' melts tension fast.",
          },
          {
            label: "\"It's fine, just don't yell next time.\"",
            points: 50,
            reaction: "The issue settles, though a slight chill lingers.",
            insight: "Meeting a repair bid with warmth instead of a lecture builds trust.",
          },
          {
            label: "\"Let's just drop it and go to bed.\"",
            points: 0,
            reaction: "You both sleep uneasy with Friday still unresolved.",
            insight: "Brief calm closure prevents tomorrow's resentment.",
          },
        ],
      },
    ],
  },
  {
    id: "us-space",
    title: "Honoring Solo Space Without Distance",
    pillar: "interdependence",
    pillarLabel: "Balance",
    hook: "One partner needs a quiet solo afternoon while the other was hoping to hang out.",
    turns: [
      {
        context: "Saturday morning over coffee. One of you feels socially drained.",
        line: "\"Would you mind if I took a quiet solo afternoon to recharge?\"",
        choices: [
          {
            label: "\"Of course - I'm glad you said so. Let's have dinner together tonight when you're refreshed.\"",
            points: 100,
            reaction: "They light up with relief and hug you before heading out.",
            insight: "Welcoming space plus anchoring a warm reconnection builds true interdependence.",
          },
          {
            label: "\"Sure, whatever you want.\"",
            points: 50,
            reaction: "They pick up a hint of hurt and feel guilty taking the break.",
            insight: "Warm clarity keeps personal space from feeling like silent distance.",
          },
          {
            label: "\"I guess you're tired of spending weekends with me.\"",
            points: 0,
            reaction: "They cancel their rest to reassure you, leaving both drained.",
            insight: "Needing recharge is about energy, not a measure of love.",
          },
        ],
      },
      {
        context: "Evening arrives and you're cooking dinner together.",
        line: "\"Thanks for giving me that quiet afternoon - I feel so much more present now.\"",
        choices: [
          {
            label: "\"I loved having a little solo time too. Ready to hear about your afternoon!\"",
            points: 100,
            reaction: "Dinner feels lighter, warmer, and genuinely fun.",
            insight: "Two rested individuals always bring richer warmth back to 'us'.",
          },
          {
            label: "\"Good, next time let me know earlier though.\"",
            points: 50,
            reaction: "They agree, though the grateful mood dips briefly.",
            insight: "Receive gratitude first; logistics can come gently later.",
          },
          {
            label: "\"Yeah, it was pretty quiet around here.\"",
            points: 0,
            reaction: "Guilt creeps back into the room.",
            insight: "Celebrating healthy boundaries reinforces trust.",
          },
        ],
      },
    ],
  },
  {
    id: "us-direct",
    title: "Asking Plainly Instead of Hinting",
    pillar: "communication",
    pillarLabel: "Communication",
    hook: "You're hoping for more warmth and help tonight without dropping passive hints.",
    turns: [
      {
        context: "It's been a heavy day and the kitchen is messy.",
        line: "\"Hey, how was your day? Everything okay?\"",
        choices: [
          {
            label: "\"Honestly I'm pretty tired. Could you handle the dishes tonight so I can decompress for 20 minutes?\"",
            points: 100,
            reaction: "They smile and say 'gladly - go put your feet up.'",
            insight: "Clear, kind requests give your partner an easy way to love you well.",
          },
          {
            label: "\"Just staring at this mountain of dishes again.\"",
            points: 50,
            reaction: "They tense up slightly, unsure if they're being criticized.",
            insight: "Hints often land as criticism; plain asks invite teamwork.",
          },
          {
            label: "\"I'm fine.\" (and scrub dishes loudly)",
            points: 0,
            reaction: "Tension fills the kitchen while they try to guess what's wrong.",
            insight: "Mind-reading wears both partners down over time.",
          },
        ],
      },
      {
        context: "Later on the couch, you want to talk about feeling closer this week.",
        line: "\"All cleaned up. How are you feeling now?\"",
        choices: [
          {
            label: "\"So much better - thank you. I'd love a phone-free walk together tomorrow evening.\"",
            points: 100,
            reaction: "They love the idea and put it right on the calendar.",
            insight: "Asking for what you want (rather than criticizing what's missing) opens doors.",
          },
          {
            label: "\"Better. Feels like we barely talk anymore though.\"",
            points: 50,
            reaction: "They look a bit deflated right after helping.",
            insight: "Frame closeness wishes as an invitation rather than a complaint.",
          },
          {
            label: "\"Good, thanks.\" (stay quiet about missing them)",
            points: 0,
            reaction: "The evening stays pleasant, though the longing goes unspoken.",
            insight: "Sharing small longings warmly is how intimacy deepens.",
          },
        ],
      },
    ],
  },
  {
    id: "us-safety",
    title: "Staying Same-Team on a Sensitive Topic",
    pillar: "safety",
    pillarLabel: "Safety",
    hook: "Discussing holiday travel plans where both families want your time.",
    turns: [
      {
        context: "Both sets of parents texted asking when you're visiting.",
        line: "\"My mom is going to be really upset if we don't spend the whole weekend there.\"",
        choices: [
          {
            label: "\"I know how much you care about her. Let's figure out a plan that protects our energy too - we're on the same team.\"",
            points: 100,
            reaction: "Their shoulders drop as they feel supported instead of tugged in half.",
            insight: "Affirming 'same team' creates safety before solving logistics.",
          },
          {
            label: "\"We always end up doing what your family wants.\"",
            points: 0,
            reaction: "They immediately go into defense mode for their family.",
            insight: "'Always' turns a shared problem into a tug-of-war.",
          },
          {
            label: "\"You handle your mom, I'll handle mine.\"",
            points: 50,
            reaction: "Practical, though both of you feel a bit alone in the stress.",
            insight: "Facing outside pressure together strengthens trust.",
          },
        ],
      },
      {
        context: "You start mapping out the weekend together.",
        line: "\"What if we stay one night instead of two so we get Sunday to ourselves?\"",
        choices: [
          {
            label: "\"I love that balance - let's tell them together warmly so it feels united.\"",
            points: 100,
            reaction: "You both feel relieved and aligned.",
            insight: "Protecting your shared rest while honoring family builds lasting peace.",
          },
          {
            label: "\"Fine, as long as we actually leave on time.\"",
            points: 50,
            reaction: "They agree, though with a touch of guardedness.",
            insight: "Soft agreement builds momentum; sharp caveats re-introduce tension.",
          },
          {
            label: "\"We'll see if she lets us leave.\"",
            points: 0,
            reaction: "Old skepticism dims the collaboration.",
            insight: "Trusting your partner's effort encourages them to follow through.",
          },
        ],
      },
    ],
  },
  {
    id: "us-rhythm",
    title: "Sharing the Weekly Load Gently",
    pillar: "shared_rhythm",
    pillarLabel: "Rhythm",
    hook: "Doing a 10-minute Sunday check-in so neither partner carries the week alone.",
    turns: [
      {
        context: "Sunday afternoon with two busy weeks ahead.",
        line: "\"This week looks packed - I'm already a little overwhelmed looking at everything.\"",
        choices: [
          {
            label: "\"Let's put everything on one list and split what's heaviest so neither of us drowns.\"",
            points: 100,
            reaction: "Seeing the week together makes it instantly feel half as heavy.",
            insight: "Making invisible tasks visible turns silent stress into shared rhythm.",
          },
          {
            label: "\"Just tell me what you want me to do.\"",
            points: 50,
            reaction: "Helpful intent, though they still carry the mental load of managing the list.",
            insight: "Co-owning the planning is just as caring as doing the chores.",
          },
          {
            label: "\"We'll figure it out as we go.\"",
            points: 0,
            reaction: "Mid-week friction builds when surprises hit.",
            insight: "Ten calm minutes on Sunday saves hours of weekday stress.",
          },
        ],
      },
      {
        context: "You've divided errands and dinners cleanly.",
        line: "\"That actually feels super doable now.\"",
        choices: [
          {
            label: "\"Let's also block Thursday night just for us - no errands, just unwinding.\"",
            points: 100,
            reaction: "You both have something warm to look forward to mid-week.",
            insight: "Scheduling rest and connection protects warmth from busyness.",
          },
          {
            label: "\"Great, let's stick to it.\"",
            points: 50,
            reaction: "Solid and organized, just missing a tiny spark of warmth.",
            insight: "Pairing logistics with one fun thing keeps check-ins joyful.",
          },
          {
            label: "\"Good, now I'm going to jump back into work.\"",
            points: 0,
            reaction: "The teamwork moment closes a bit abruptly.",
            insight: "A brief warm pause seals the feeling of partnership.",
          },
        ],
      },
    ],
  },
];

const FEELINGS = [
  { id: "closer", label: "Closer" },
  { id: "clearer", label: "Clearer" },
  { id: "hopeful", label: "Hopeful" },
  { id: "thoughtful", label: "Thoughtful" },
];

export function CouplesPracticeView() {
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });
  const [sessions, setSessions] = useState<CouplesPracticeRecord[]>([]);
  const [active, setActive] = useState<CouplesScenario | null>(null);
  const [turnIdx, setTurnIdx] = useState(0);
  const [picked, setPicked] = useState<CouplesChoice | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);
  const [feeling, setFeeling] = useState<string | null>(null);
  const [showScores, setShowScores] = useState(false);

  useEffect(() => {
    setNames(getPersonalNames());
    setShowScores(getWorkspacePrefs().showScores);
    const unsub = subscribePersonalNames(setNames);
    const unsubPrefs = subscribeWorkspacePrefs(() => {
      setShowScores(getWorkspacePrefs().showScores);
    });
    loadCouplesData().then((b) => setSessions(b.practiceSessions));
    const unsubSpace = subscribeActiveCouplesSpaceId(() => {
      loadCouplesData().then((b) => setSessions(b.practiceSessions));
    });
    return () => {
      unsub();
      unsubPrefs();
      unsubSpace();
    };
  }, []);

  const labels = formatPartnerLabels(names);

  const startScenario = (sc: CouplesScenario) => {
    setActive(sc);
    setTurnIdx(0);
    setPicked(null);
    setScores([]);
    setDone(false);
    setLastId(null);
    setFeeling(null);
    sfx.tick(560);
  };

  const pickChoice = (ch: CouplesChoice) => {
    if (picked) return;
    setPicked(ch);
    sfx.tick(ch.points === 100 ? 640 : 480);
  };

  const nextTurn = async () => {
    if (!active || !picked) return;
    const nextScores = [...scores, picked.points];
    setScores(nextScores);
    if (turnIdx + 1 < active.turns.length) {
      setTurnIdx((i) => i + 1);
      setPicked(null);
      sfx.tick(540);
    } else {
      const avg = Math.round(nextScores.reduce((a, b) => a + b, 0) / nextScores.length);
      setDone(true);
      sfx.chime();
      const res = await recordCouplesPractice({
        scenarioId: active.id,
        scenarioTitle: active.title,
        pillar: active.pillar,
        score: avg,
      });
      setLastId(res.id);
      setSessions(res.bundle.practiceSessions);
    }
  };

  if (active && done) {
    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length));
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl mx-auto py-8 text-center space-y-7"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/35 bg-emerald-500/12 text-emerald-300">
          <Check className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs text-zinc-500">{active.title}</div>
          <h1 className="font-serif-soft text-3xl text-zinc-50">
            {showScores
              ? `${avg}% calm connection`
              : avg >= 85
                ? "Warm, steady repair"
                : avg >= 50
                  ? "A grounded rehearsal"
                  : "A thoughtful reflection"}
          </h1>
          <p className="text-sm text-zinc-400">
            Practiced for {labels.pairTitle} - saved quietly in your couples space.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="text-xs text-zinc-400">How did that feel?</div>
          <div className="flex flex-wrap justify-center gap-2">
            {FEELINGS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={async () => {
                  setFeeling(f.id);
                  sfx.tick(580);
                  if (lastId) {
                    const next = await updateCouplesPracticeFeeling(lastId, f.id);
                    setSessions(next.practiceSessions);
                  }
                }}
                className={`rounded-full px-4 py-1.5 text-xs border transition cursor-pointer ${
                  feeling === f.id
                    ? "border-emerald-400/45 bg-emerald-500/16 text-emerald-100"
                    : "border-[var(--border-subtle)] bg-white/[0.025] text-zinc-300 hover:bg-white/[0.06]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => startScenario(active)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-5 py-2.5 text-xs text-zinc-300 hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Try again
          </button>
          <button
            type="button"
            onClick={() => setActive(null)}
            className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium cursor-pointer"
          >
            All scenarios
          </button>
        </div>
      </motion.div>
    );
  }

  if (active) {
    const turn = active.turns[turnIdx];
    return (
      <div className="max-w-2xl mx-auto py-4 space-y-7">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-medium text-zinc-200 truncate">
              {active.title}
            </span>
            <span className="text-zinc-500 shrink-0">{active.pillarLabel}</span>
          </div>
          <div
            role="progressbar"
            aria-label={`Turn ${turnIdx + 1} of ${active.turns.length}`}
            aria-valuemin={1}
            aria-valuemax={active.turns.length}
            aria-valuenow={turnIdx + 1}
            className="flex items-center gap-1.5"
          >
            {active.turns.map((_, idx) => (
              <div
                key={idx}
                className="h-[2.5px] flex-1 overflow-hidden rounded-full bg-zinc-500/25"
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    idx < turnIdx
                      ? "w-full bg-zinc-200/75"
                      : idx === turnIdx
                        ? "w-full bg-zinc-100"
                        : "w-0 bg-transparent"
                  }`}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs text-zinc-400">{turn.context}</p>
          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500 font-medium pl-0.5">
              They say
            </div>
            <div className="rounded-2xl rounded-bl-sm border border-white/[0.06] border-l-2 border-l-[var(--text-muted)] bg-white/[0.04] px-5 py-4 sm:px-6 sm:py-5 font-serif-soft text-xl text-zinc-50 leading-snug">
              {turn.line}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {!picked && (
            <div className="flex items-center justify-between px-0.5 text-[11px] text-zinc-400">
              <span>How do you respond?</span>
              <span className="sm:hidden text-[10px] text-zinc-500">
                Tap a reply
              </span>
            </div>
          )}
          {turn.choices.map((ch, idx) => {
            const isPicked = picked === ch;
            return (
              <button
                key={idx}
                type="button"
                disabled={Boolean(picked)}
                onClick={() => pickChoice(ch)}
                className={`group w-full rounded-2xl border p-4 text-left text-sm transition cursor-pointer ${
                  isPicked
                    ? ch.points === 100
                      ? "border-emerald-400/45 bg-emerald-500/12 text-zinc-50"
                      : "border-amber-400/40 bg-amber-500/10 text-zinc-100"
                    : picked
                      ? "border-[var(--border-subtle)] bg-white/[0.015] text-zinc-500 opacity-60"
                      : "border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] hover:border-[var(--border-strong)] active:scale-[0.99] text-zinc-200"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span>{ch.label}</span>
                  {!picked && (
                    <ChevronRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 transition shrink-0" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {picked && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mirror-card rounded-2xl p-5 space-y-3"
          >
            <p className="text-sm text-zinc-100 leading-relaxed">{picked.reaction}</p>
            <p className="text-xs text-emerald-300/90 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 shrink-0" /> {picked.insight}
            </p>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => void nextTurn()}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium cursor-pointer"
              >
                {turnIdx + 1 < active.turns.length ? "Continue" : "Finish"}{" "}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}

        <div className="border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={() => setActive(null)}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All scenarios
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs text-zinc-500">Repair Practice · {labels.pairTitle}</div>
          <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
            Practice calm repair together
          </h1>
          <p className="text-sm text-zinc-400">
            Short everyday couples moments to rehearse turning toward each other with kindness.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const pick = COUPLES_SCENARIOS[Math.floor(Math.random() * COUPLES_SCENARIOS.length)];
            startScenario(pick);
          }}
          className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <Shuffle className="h-3.5 w-3.5" /> Choose for us
        </button>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {COUPLES_SCENARIOS.map((sc) => {
          const best = sessions
            .filter((s) => s.scenarioId === sc.id)
            .reduce<number | null>((m, s) => (m === null || s.score > m ? s.score : m), null);
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => startScenario(sc)}
              className="group mirror-card rounded-2xl hover:border-[var(--border-strong)] hover:-translate-y-0.5 p-5 text-left transition duration-200 flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <HeartHandshake className="h-3.5 w-3.5 text-emerald-400" />
                  {sc.pillarLabel}
                </span>
                <div className="font-serif-soft text-lg text-zinc-50">{sc.title}</div>
                <p className="text-xs text-zinc-400 leading-relaxed">{sc.hook}</p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs text-zinc-500">
                <span>
                  {best !== null ? (
                    showScores ? (
                      `${best}% calm`
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-300/90">
                        <Check className="h-3 w-3" /> Practiced
                      </span>
                    )
                  ) : (
                    "2 turns · ~1 min"
                  )}
                </span>
                <span className="inline-flex items-center gap-1 text-zinc-200 font-medium">
                  Start <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
