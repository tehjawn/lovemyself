import type { ChoiceQuality, ScenarioNode } from "./types";

export interface RawGeneratedChoice {
  label?: unknown;
  quality?: unknown;
  points?: unknown;
  partnerReaction?: unknown;
  insight?: unknown;
}

export interface RawGeneratedTurn {
  context?: unknown;
  speakerLine?: unknown;
  initiating?: unknown;
  choices?: RawGeneratedChoice[];
}

/**
 * Computes the actual playable turn depth of a ScenarioChain starting from
 * its opening node, handling linear, branching, 1-step, 2-step, 3-step,
 * or 4+-step scenarios accurately without hard-coding a floor of 3.
 */
export function getScenarioStepCount(nodes: ScenarioNode[]): number {
  if (!Array.isArray(nodes) || nodes.length === 0) return 1;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const memo = new Map<string, number>();

  const longestFrom = (id: string, visiting: Set<string>): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id)) return 0;
    const node = nodeMap.get(id);
    if (!node) return 0;
    visiting.add(id);
    let maxNext = 0;
    for (const choice of node.choices || []) {
      if (choice.nextNodeId && nodeMap.has(choice.nextNodeId)) {
        maxNext = Math.max(maxNext, longestFrom(choice.nextNodeId, visiting));
      }
    }
    visiting.delete(id);
    const depth = 1 + maxNext;
    memo.set(id, depth);
    return depth;
  };

  return Math.max(1, longestFrom(nodes[0].id, new Set()));
}

export function cleanScenarioText(value: unknown): string {
  return String(value || "")
    .replace(/\u2014/g, " - ")
    .replace(/\u2013/g, " - ")
    .trim();
}

export function extractValidGeneratedTurns(
  rawTurns: unknown,
  maxTurns = 3
): RawGeneratedTurn[] {
  if (!Array.isArray(rawTurns)) return [];
  const valid: RawGeneratedTurn[] = [];
  for (const item of rawTurns) {
    if (!item || typeof item !== "object") continue;
    const turn = item as RawGeneratedTurn;
    const context = cleanScenarioText(turn.context);
    const speakerLine = cleanScenarioText(turn.speakerLine);
    const isInitiatingTurn1 =
      valid.length === 0 &&
      (turn.initiating === true || (!speakerLine && context.length > 0));
    const choices = Array.isArray(turn.choices)
      ? turn.choices.filter(
          (c) => c && typeof c === "object" && cleanScenarioText(c.label).length > 0
        )
      : [];
    if ((!speakerLine && !isInitiatingTurn1) || choices.length < 2) continue;
    valid.push({
      context,
      speakerLine: isInitiatingTurn1 ? "" : speakerLine,
      initiating: isInitiatingTurn1 || undefined,
      choices: choices.slice(0, 3),
    });
    if (valid.length >= maxTurns) break;
  }
  return valid;
}

export function normalizeGeneratedTurnsToNodes(
  rawTurns: RawGeneratedTurn[]
): ScenarioNode[] {
  return rawTurns.map((t, idx) => {
    const nextId = idx + 1 < rawTurns.length ? `n${idx + 2}` : null;
    const normalizedChoices = (t.choices || []).slice(0, 3).map((c, ci) => {
      const rawQuality = String(c.quality || "").toLowerCase().trim();
      let quality: ChoiceQuality;
      if (rawQuality === "grounded" || rawQuality === "mixed" || rawQuality === "reactive") {
        quality = rawQuality;
      } else if (Number(c.points) >= 80) {
        quality = "grounded";
      } else if (Number(c.points) >= 40) {
        quality = "mixed";
      } else {
        quality = "reactive";
      }

      const points: 0 | 50 | 100 =
        quality === "grounded" ? 100 : quality === "mixed" ? 50 : 0;

      return {
        id: `c${ci}`,
        label: cleanScenarioText(c.label),
        quality,
        points,
        partnerReaction:
          cleanScenarioText(c.partnerReaction) ||
          "They pause for a moment, taking in what you just said.",
        insight:
          cleanScenarioText(c.insight) ||
          "Steady, plain words keep the conversation open.",
        nextNodeId: nextId,
      };
    });

    // Guarantee at least one grounded option if the model mislabeled all choices
    if (
      normalizedChoices.length > 0 &&
      !normalizedChoices.some((c) => c.quality === "grounded")
    ) {
      normalizedChoices[0] = {
        ...normalizedChoices[0],
        quality: "grounded",
        points: 100,
      };
    }

    return {
      id: `n${idx + 1}`,
      stepNumber: idx + 1,
      context: cleanScenarioText(t.context),
      speakerLine: cleanScenarioText(t.speakerLine),
      ...(idx === 0 && t.initiating ? { initiating: true } : {}),
      choices: normalizedChoices,
    };
  });
}

export function formatTurnCountLabel(
  nodes: ScenarioNode[],
  suffix = "Custom"
): string {
  const count = getScenarioStepCount(nodes);
  return `${count} ${count === 1 ? "turn" : "turns"} · ${suffix}`;
}
