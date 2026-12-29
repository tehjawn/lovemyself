import {
  QUIET_KEYS_THREADS,
  type QuietChatThread,
} from "@/components/quietKeysThreads";
import type { ScenarioChain, ScenarioChoice, ScenarioNode } from "./types";

/**
 * Cleanly normalizes any spoken or texted choice label into natural typeable text:
 * - Strips wrapping quotes ("..." or '...')
 * - Strips trailing parenthetical stage directions like "(tight jaw)"
 * - Normalizes curly quotes/dashes to standard ASCII characters for effortless typing
 */
export function normalizeForTyping(raw: string): string {
  return raw
    .trim()
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/** Convert a 3-turn QuietChatThread into a first-class ScenarioChain with format: "text" */
export function threadToScenarioChain(
  thread: QuietChatThread,
  indexSeed: number
): ScenarioChain {
  const nodes: ScenarioNode[] = thread.turns.map((turn, idx) => {
    const stepNumber = idx + 1;
    const nextNodeId = idx < thread.turns.length - 1 ? `t${stepNumber + 1}` : null;
    const nextIncoming =
      idx < thread.turns.length - 1
        ? thread.turns[idx + 1].incoming
        : thread.closingReply;

    const rawChoices: ScenarioChoice[] = [
      {
        id: `t${stepNumber}-grounded`,
        label: turn.grounded,
        quality: "grounded",
        points: 100,
        partnerReaction: `They write back: "${nextIncoming}"`,
        insight: turn.insight,
        nextNodeId,
      },
      {
        id: `t${stepNumber}-mixed`,
        label: turn.mixed,
        quality: "mixed",
        points: 50,
        partnerReaction:
          "The reply lands a little anxious or hedged, putting subtle pressure on them to reassure you.",
        insight: `${turn.insight} Try dropping the apology or extra hedge next time.`,
        nextNodeId,
      },
      {
        id: `t${stepNumber}-reactive`,
        label: turn.reactive,
        quality: "reactive",
        points: 0,
        partnerReaction:
          "The sharp edge turns the focus onto tone and defensiveness instead of solving the moment.",
        insight: `${turn.insight} Skipping the sting keeps the thread calm.`,
        nextNodeId,
      },
    ];

    // Deterministic rotation so grounded isn't always in slot 1
    const rot = (indexSeed + idx * 2) % 3;
    const choices = [...rawChoices.slice(rot), ...rawChoices.slice(0, rot)];

    return {
      id: `t${stepNumber}`,
      stepNumber,
      context: idx === 0 ? thread.hook : "",
      speakerLine: turn.incoming,
      choices,
    };
  });

  return {
    id: thread.id,
    title: thread.title,
    dimension: thread.dimension,
    dimensionLabel: thread.dimensionLabel,
    durationLabel: "3 turns · ~1 min",
    hook: thread.hook,
    format: "text",
    closingReply: thread.closingReply,
    nodes,
  };
}

/** All 18 natural everyday Text Threads as unified ScenarioChain objects */
export const TEXT_THREAD_SCENARIOS: ScenarioChain[] = QUIET_KEYS_THREADS.map(
  (thread, idx) => threadToScenarioChain(thread, idx)
);
