import type { DimensionId } from "@/modules/assessment/types";
import type { ScenarioChain } from "./types";

export interface ExtraScenarioMeta {
  id: string;
  title: string;
  dimension: DimensionId;
  dimensionLabel: string;
  durationLabel: string;
  hook: string;
  chunk: "a" | "b";
}

export const EXTRA_SCENARIO_CATALOG: ExtraScenarioMeta[] = [
  {
    id: "missed-detail",
    title: "The Missed Detail",
    dimension: "ownership",
    dimensionLabel: "Ownership",
    durationLabel: "3 turns · ~1 min",
    hook: "You forgot to send an updated file before a team call, and a coworker points it out.",
    chunk: "a",
  },
  {
    id: "forgotten-errand",
    title: "The Forgotten Errand",
    dimension: "ownership",
    dimensionLabel: "Ownership",
    durationLabel: "3 turns · ~1 min",
    hook: "You promised to pick up something important on your way home and completely forgot.",
    chunk: "a",
  },
  {
    id: "late-arrival",
    title: "Running Twenty Minutes Late",
    dimension: "ownership",
    dimensionLabel: "Ownership",
    durationLabel: "3 turns · ~1 min",
    hook: "You arrive late to dinner with a close friend again, and they're visibly annoyed.",
    chunk: "a",
  },
  {
    id: "different-weekend",
    title: "Different Weekend Ideas",
    dimension: "autonomy",
    dimensionLabel: "Autonomy",
    durationLabel: "3 turns · ~1 min",
    hook: "Your partner wants a weekend trip with old friends while you'd rather stay home.",
    chunk: "a",
  },
  {
    id: "saying-no-favor",
    title: "Saying No to a Favor",
    dimension: "autonomy",
    dimensionLabel: "Autonomy",
    durationLabel: "3 turns · ~1 min",
    hook: "A close friend asks you to help them move on your only free Saturday in a month.",
    chunk: "a",
  },
  {
    id: "mood-weather",
    title: "Their Bad Mood",
    dimension: "autonomy",
    dimensionLabel: "Autonomy",
    durationLabel: "3 turns · ~1 min",
    hook: "Your partner comes home quiet and grumpy, and you feel pulled to fix it or blame yourself.",
    chunk: "a",
  },
  {
    id: "post-boundary-guilt",
    title: "Holding a Boundary Through Guilt",
    dimension: "autonomy",
    dimensionLabel: "Autonomy",
    durationLabel: "3 turns · ~1 min",
    hook: "You politely declined hosting a family gathering, and now a guilt-laced text makes you want to backtrack.",
    chunk: "a",
  },
  {
    id: "wrong-turn-traffic",
    title: "Wrong Turn in Traffic",
    dimension: "deescalation",
    dimensionLabel: "De-escalation",
    durationLabel: "3 turns · ~1 min",
    hook: "Running late in heavy traffic, you miss an exit and tempers flare inside the car.",
    chunk: "a",
  },
  {
    id: "family-dinner-jab",
    title: "The Family Dinner Jab",
    dimension: "deescalation",
    dimensionLabel: "De-escalation",
    durationLabel: "3 turns · ~1 min",
    hook: "A relative makes a sharp, unsolicited comment about your life choices at the dinner table.",
    chunk: "a",
  },
  {
    id: "tense-work-thread",
    title: "The Heated Work Thread",
    dimension: "deescalation",
    dimensionLabel: "De-escalation",
    durationLabel: "3 turns · ~1 min",
    hook: "A teammate posts a sharp message in a public channel blaming a delay on your team.",
    chunk: "a",
  },
  {
    id: "unexpected-feedback",
    title: "Unexpected Feedback",
    dimension: "non_reactive",
    dimensionLabel: "Non-Reactive",
    durationLabel: "3 turns · ~1 min",
    hook: "Someone gives candid critique on a project you spent all week perfecting.",
    chunk: "b",
  },
  {
    id: "unsolicited-advice",
    title: "Unsolicited Advice",
    dimension: "non_reactive",
    dimensionLabel: "Non-Reactive",
    durationLabel: "3 turns · ~1 min",
    hook: "You're venting about a rough day and they immediately jump in telling you what you should have done.",
    chunk: "b",
  },
  {
    id: "changed-plans",
    title: "Last-Minute Plan Change",
    dimension: "non_reactive",
    dimensionLabel: "Non-Reactive",
    durationLabel: "3 turns · ~1 min",
    hook: "A close friend cancels Friday dinner two hours before because they're wiped out.",
    chunk: "b",
  },
  {
    id: "parent-wont-change",
    title: "When Someone Won't Hear You",
    dimension: "non_reactive",
    dimensionLabel: "Non-Reactive",
    durationLabel: "3 turns · ~1 min",
    hook: "You calmly share a hurt feeling with a parent, and they immediately flip into 'I guess I'm just terrible then.'",
    chunk: "b",
  },
  {
    id: "quiet-imbalance",
    title: "The Quiet Imbalance",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    durationLabel: "3 turns · ~1 min",
    hook: "You've handled groceries and cleanup for three weeks straight and resentment is quietly building.",
    chunk: "b",
  },
  {
    id: "awkward-dinner-bill",
    title: "The Awkward Dinner Bill",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    durationLabel: "3 turns · ~1 min",
    hook: "A friend suggests splitting a pricey group check evenly when you only ordered a small plate.",
    chunk: "b",
  },
  {
    id: "asking-for-comfort",
    title: "Asking for Comfort",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    durationLabel: "3 turns · ~1 min",
    hook: "You've had a genuinely rough week and want closeness, but your instinct is to go quiet.",
    chunk: "b",
  },
  {
    id: "brusk-text",
    title: "The Curt Text",
    dimension: "repair",
    dimensionLabel: "Repair",
    durationLabel: "3 turns · ~1 min",
    hook: "You sent a snappy, impatient text yesterday when stressed, and the thread has been quiet since.",
    chunk: "b",
  },
  {
    id: "talking-over-them",
    title: "Talking Over Them",
    dimension: "repair",
    dimensionLabel: "Repair",
    durationLabel: "3 turns · ~1 min",
    hook: "Mid-dinner you glanced at your phone and cut off a story they were excited to share.",
    chunk: "b",
  },
  {
    id: "after-family-clash",
    title: "Checking In After Tension",
    dimension: "repair",
    dimensionLabel: "Repair",
    durationLabel: "3 turns · ~1 min",
    hook: "You and a sibling got sharp on a phone call about family plans and hung up stiffly.",
    chunk: "b",
  },
];

let chunkAPromise: Promise<ScenarioChain[]> | null = null;
let chunkBPromise: Promise<ScenarioChain[]> | null = null;

export function prefetchExtraScenarioChunk(chunk: "a" | "b"): Promise<ScenarioChain[]> {
  if (chunk === "a") {
    if (!chunkAPromise) {
      chunkAPromise = import("./scenariosExtraA").then((m) => m.EXTRA_SCENARIOS_A);
    }
    return chunkAPromise;
  }
  if (!chunkBPromise) {
    chunkBPromise = import("./scenariosExtraB").then((m) => m.EXTRA_SCENARIOS_B);
  }
  return chunkBPromise;
}

export async function loadExtraScenarioById(
  id: string,
  chunk: "a" | "b"
): Promise<ScenarioChain | null> {
  const list = await prefetchExtraScenarioChunk(chunk);
  return list.find((s) => s.id === id) ?? null;
}
