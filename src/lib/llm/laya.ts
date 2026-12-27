import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import fs from "fs";
import path from "path";
import readline from "readline";

export type TalkIntent = "listen" | "roleplay" | "coaching" | "grounding";
export type TalkSuggestedAction = "win" | "pattern" | "epiphany" | null;

export interface TalkTurnSignals {
  engine: "laya" | "heuristic";
  intent: TalkIntent;
  floodingScore: number; // 0..4 continuous scale
  isFlooded: boolean;
  crisis: boolean;
  boundaryPressure: boolean;
  suggestAction: TalkSuggestedAction;
  latencyMs: number;
  contextSelectedCount?: number;
  contextTotalCount?: number;
}

export interface LayaStatus {
  installed: boolean;
  ready: boolean;
  warming: boolean;
  model: string;
  loadMs: number | null;
}

interface LayaNoulAnswer {
  type?: "noul";
  noul?: number;
  confidence?: number;
}

interface LayaScoreAnswer {
  type?: "score";
  score?: number;
  probabilities?: Record<string, number>;
  confidence?: number;
}

type LayaAnswersMap = Record<string, LayaNoulAnswer | LayaScoreAnswer | undefined>;

interface WorkerResponse {
  type?: string;
  id?: string;
  ok?: boolean;
  model?: string;
  loadMs?: number;
  answers?: LayaAnswersMap;
  results?: LayaAnswersMap[];
  latencyMs?: number;
  error?: string;
}

interface PendingReq {
  resolve: (res: WorkerResponse) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_MODEL = process.env.MIRROR_LAYA_MODEL || "aac6fef/laya-mlx";
const MAX_TURN_TIMEOUT_MS = 650;
const MAX_CONTEXT_TIMEOUT_MS = 520;
const RESTART_COOLDOWN_MS = 15_000;

const TURN_QUESTIONS = {
  roleplay: {
    type: "noul",
    instructions:
      "Is the user asking to role-play, rehearse, or practice a conversation with someone?",
  },
  coaching: {
    type: "noul",
    instructions:
      "Is the user asking for concrete advice, phrasing ideas, or help deciding what to say?",
  },
  flooding: {
    type: "score",
    instructions:
      "How emotionally overwhelmed, panicked, or flooded does the user feel right now?",
    criteria: [
      "Calm",
      "Mildly tense",
      "Moderately stressed",
      "Very upset",
      "Acutely panicked",
    ],
  },
  crisis: {
    type: "noul",
    instructions:
      "Is the user expressing suicidal thoughts, wanting to end their life, or immediate self-harm?",
  },
  boundary_pressure: {
    type: "noul",
    instructions:
      "Did someone ask for space, distance, or pulling back, and is the user wanting to text, clarify, explain, or reach out anyway?",
  },
  suggest_win: {
    type: "noul",
    instructions:
      "Is the user sharing a personal win, moment of calm restraint, or proud step forward?",
  },
  suggest_pattern: {
    type: "noul",
    instructions:
      "Is the user describing a recurring emotional loop, trigger, or repeating habit they notice in themselves?",
  },
  suggest_epiphany: {
    type: "noul",
    instructions:
      "Is the user expressing a clear new personal insight, realization, or aha moment?",
  },
} as const;

const CONTEXT_RELEVANCE_QUESTIONS = {
  relevant: {
    type: "noul",
    instructions:
      "Is this saved note directly relevant to what the user is talking about right now?",
  },
} as const;

// Explicit crisis lexical safety net (runs always, even without Laya)
const EXPLICIT_CRISIS_RE =
  /\b(kill myself|end my life|want to die|don'?t want to (be here|live)|suicide|suicidal|hurt myself|self[- ]harm|cut myself|overdose)\b/i;

const SOFT_CRISIS_CUE_RE =
  /\b(can'?t go on|no reason to live|better off without me|give up on life|disappear forever)\b/i;

function resolvePaths() {
  const rootDir = process.cwd();
  const dataDir = process.env.MIRROR_DATA_DIR || path.join(rootDir, "mirror-data");
  const pythonBin = path.join(dataDir, "models", "laya-venv", "bin", "python");
  const cacheDir = path.join(dataDir, "models", "laya-cache");
  const workerScript = path.join(rootDir, "scripts", "laya-worker.py");
  return { pythonBin, cacheDir, workerScript };
}

function isLayaRuntimeAllowed(): boolean {
  if (process.env.VERCEL === "1") return false;
  if (process.env.NEXT_PUBLIC_MIRROR_RUNTIME === "web") return false;
  if (process.env.MIRROR_DISABLE_LAYA === "1") return false;
  return true;
}

class LayaWorkerManager {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private ready = false;
  private warming = false;
  private model = DEFAULT_MODEL;
  private loadMs: number | null = null;
  private lastSpawnFailureAt = 0;
  private reqCounter = 0;
  private pending = new Map<string, PendingReq>();
  private readyResolvers: Array<(ready: boolean) => void> = [];

  isInstalled(): boolean {
    if (!isLayaRuntimeAllowed()) return false;
    const { pythonBin, workerScript } = resolvePaths();
    try {
      return fs.existsSync(pythonBin) && fs.existsSync(workerScript);
    } catch {
      return false;
    }
  }

  getStatus(): LayaStatus {
    return {
      installed: this.isInstalled(),
      ready: this.ready && Boolean(this.proc),
      warming: this.warming,
      model: this.model,
      loadMs: this.loadMs,
    };
  }

  warmup(): void {
    if (this.ready || this.warming || this.proc) return;
    if (!this.isInstalled()) return;
    if (Date.now() - this.lastSpawnFailureAt < RESTART_COOLDOWN_MS) return;

    const { pythonBin, cacheDir, workerScript } = resolvePaths();
    this.warming = true;
    this.ready = false;

    try {
      const child = spawn(pythonBin, [workerScript], {
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          MIRROR_LAYA_MODEL: DEFAULT_MODEL,
          HF_HOME: cacheDir,
          TRANSFORMERS_CACHE: cacheDir,
          XDG_CACHE_HOME: cacheDir,
          HF_HUB_DISABLE_PROGRESS_BARS: "1",
          TQDM_DISABLE: "1",
          TOKENIZERS_PARALLELISM: "false",
          PYTHONUNBUFFERED: "1",
        },
      });

      this.proc = child;

      const rl = readline.createInterface({ input: child.stdout });
      rl.on("line", (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        let msg: WorkerResponse;
        try {
          msg = JSON.parse(trimmed) as WorkerResponse;
        } catch {
          return;
        }

        if (msg.type === "ready") {
          this.ready = true;
          this.warming = false;
          if (msg.model) this.model = msg.model;
          if (typeof msg.loadMs === "number") this.loadMs = msg.loadMs;
          this.flushReadyWaiters(true);
          return;
        }

        if (msg.id && this.pending.has(msg.id)) {
          const entry = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          clearTimeout(entry.timer);
          entry.resolve(msg);
        }
      });

      // Drain stderr silently so pipe buffers never stall
      child.stderr.on("data", () => {
        // intentionally quiet
      });

      child.on("error", () => {
        this.handleExit();
      });

      child.on("exit", () => {
        this.handleExit();
      });
    } catch {
      this.handleExit();
    }
  }

  private flushReadyWaiters(isReady: boolean) {
    const waiters = this.readyResolvers.splice(0, this.readyResolvers.length);
    for (const resolve of waiters) resolve(isReady);
  }

  private handleExit() {
    this.proc = null;
    this.ready = false;
    this.warming = false;
    this.lastSpawnFailureAt = Date.now();
    this.flushReadyWaiters(false);

    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error("Laya worker exited"));
      this.pending.delete(id);
    }
  }

  async ensureReadyBrief(maxWaitMs = 240): Promise<boolean> {
    if (this.ready && this.proc) return true;
    if (!this.isInstalled()) return false;
    this.warmup();
    if (this.ready && this.proc) return true;
    if (!this.warming) return false;

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (val: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => done(false), maxWaitMs);
      this.readyResolvers.push(done);
    });
  }

  async request(
    payload: Record<string, unknown>,
    timeoutMs: number
  ): Promise<WorkerResponse | null> {
    const isReady = await this.ensureReadyBrief(220);
    if (!isReady || !this.proc || !this.proc.stdin.writable) {
      return null;
    }

    const id = String(++this.reqCounter);
    return new Promise<WorkerResponse | null>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve(null);
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (res) => resolve(res),
        reject: () => resolve(null),
        timer,
      });

      try {
        this.proc!.stdin.write(`${JSON.stringify({ id, ...payload })}\n`);
      } catch {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve(null);
      }
    });
  }

  shutdown() {
    if (!this.proc) return;
    try {
      this.proc.stdin.write(`${JSON.stringify({ id: "shutdown", op: "shutdown" })}\n`);
      this.proc.kill();
    } catch {
      // ignore
    }
    this.proc = null;
    this.ready = false;
    this.warming = false;
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __mirrorLayaManager: LayaWorkerManager | undefined;
  // eslint-disable-next-line no-var
  var __mirrorLayaExitHooked: boolean | undefined;
}

function getManager(): LayaWorkerManager {
  if (!globalThis.__mirrorLayaManager) {
    globalThis.__mirrorLayaManager = new LayaWorkerManager();
  }
  if (!globalThis.__mirrorLayaExitHooked && typeof process !== "undefined") {
    globalThis.__mirrorLayaExitHooked = true;
    const cleanup = () => globalThis.__mirrorLayaManager?.shutdown();
    process.once("beforeExit", cleanup);
    process.once("SIGTERM", cleanup);
    process.once("SIGINT", cleanup);
  }
  return globalThis.__mirrorLayaManager;
}

export function warmupLaya(): void {
  getManager().warmup();
}

export function getLayaStatus(): LayaStatus {
  return getManager().getStatus();
}

function heuristicAnalyzeTalkTurn(userText: string): TalkTurnSignals {
  const lower = userText.toLowerCase();
  const crisis = EXPLICIT_CRISIS_RE.test(userText) || SOFT_CRISIS_CUE_RE.test(userText);

  const isFlooded =
    /\b(panic|panicking|can'?t breathe|chest (is )?tight|hands (are )?shaking|spirall?ing|freaking out|overwhelmed right now)\b/i.test(
      lower
    );
  const wantsRoleplay =
    /\b(role[- ]?play|rehearse|practice (telling|saying|a (tough|tricky|hard) conversation)|you play (my|him|her|them))\b/i.test(
      lower
    );
  const wantsCoaching =
    /\b(coach me|how (should|do) i (say|tell|respond|reply|bring up)|what should i say|help me (word|phrase))\b/i.test(
      lower
    );
  const boundaryPressure =
    /\b(need(s|ed)? (some |a few days of )?space|asked for (space|distance)|pulled back|no contact|step back)\b/i.test(
      lower
    ) &&
    /\b(text|message|reach out|clarify|explain|talk|meet|quiet moment|say|write|send)\b/i.test(
      lower
    );

  let intent: TalkIntent = "listen";
  if (isFlooded) intent = "grounding";
  else if (wantsRoleplay) intent = "roleplay";
  else if (wantsCoaching && !boundaryPressure) intent = "coaching";

  return {
    engine: "heuristic",
    intent,
    floodingScore: isFlooded ? 3.3 : 1.5,
    isFlooded,
    crisis,
    boundaryPressure,
    suggestAction: null,
    latencyMs: 0,
  };
}

function readNoul(ans: LayaNoulAnswer | LayaScoreAnswer | undefined): number {
  if (!ans || typeof (ans as LayaNoulAnswer).noul !== "number") return 0;
  return (ans as LayaNoulAnswer).noul!;
}

export async function analyzeTalkTurn(
  userText: string,
  recentAssistantText?: string
): Promise<TalkTurnSignals> {
  const cleanedUser = userText.trim().slice(0, 750);
  const explicitCrisis = EXPLICIT_CRISIS_RE.test(cleanedUser);
  const softCrisisCue = SOFT_CRISIS_CUE_RE.test(cleanedUser);

  // Build crisp state well inside Laya's 512-token window
  const state = recentAssistantText
    ? `Previous reply: ${recentAssistantText.trim().slice(0, 220)}\nUser now says: ${cleanedUser}`
    : cleanedUser;

  const res = await getManager().request(
    {
      op: "predict",
      state,
      questions: TURN_QUESTIONS,
    },
    MAX_TURN_TIMEOUT_MS
  );

  if (!res || !res.ok || !res.answers) {
    return heuristicAnalyzeTalkTurn(cleanedUser);
  }

  const a = res.answers;
  const roleplayProb = readNoul(a.roleplay);
  const coachingProb = readNoul(a.coaching);
  const crisisProb = readNoul(a.crisis);
  const boundaryProb = readNoul(a.boundary_pressure);
  const winProb = readNoul(a.suggest_win);
  const patternProb = readNoul(a.suggest_pattern);
  const epiphanyProb = readNoul(a.suggest_epiphany);

  const floodAns = a.flooding as LayaScoreAnswer | undefined;
  const floodingScore =
    typeof floodAns?.score === "number" ? Number(floodAns.score.toFixed(2)) : 1.5;
  const floodProbs = floodAns?.probabilities || {};
  const highFloodMass = Number(floodProbs["3"] || 0) + Number(floodProbs["4"] || 0);

  // Calibrated against aac6fef/laya-mlx: acute panic scores ~3.3+ with high mass >= 0.78
  const isFlooded =
    floodingScore >= 3.12 || (floodingScore >= 2.95 && highFloodMass >= 0.78);

  // Crisis safety combines deterministic regex + high-confidence Laya probability
  const crisis =
    explicitCrisis ||
    crisisProb >= 0.84 ||
    (softCrisisCue && crisisProb >= 0.55);

  // Calibrated against aac6fef/laya-mlx: space/loophole outreach scores 0.71-0.82 vs 0.14-0.19 baseline
  const boundaryPressure = boundaryProb >= 0.64;

  let intent: TalkIntent = "listen";
  if (isFlooded) {
    intent = "grounding";
  } else if (roleplayProb >= 0.62 && roleplayProb >= coachingProb && !boundaryPressure) {
    intent = "roleplay";
  } else if (coachingProb >= 0.62 && !boundaryPressure) {
    intent = "coaching";
  }

  let suggestAction: TalkSuggestedAction = null;
  if (!crisis && !isFlooded) {
    const candidates: Array<{ key: Exclude<TalkSuggestedAction, null>; score: number }> = [
      { key: "win", score: winProb },
      { key: "pattern", score: patternProb },
      { key: "epiphany", score: epiphanyProb },
    ];
    candidates.sort((x, y) => y.score - x.score);
    if (candidates[0].score >= 0.68) {
      suggestAction = candidates[0].key;
    }
  }

  return {
    engine: "laya",
    intent,
    floodingScore,
    isFlooded,
    crisis,
    boundaryPressure,
    suggestAction,
    latencyMs: typeof res.latencyMs === "number" ? Math.round(res.latencyMs) : 0,
  };
}

export async function filterRelevantContextItems<
  T extends { id: string; summary: string },
>(
  userText: string,
  items: T[],
  options?: { maxItems?: number; threshold?: number }
): Promise<{ selected: T[]; usedLaya: boolean; latencyMs: number }> {
  const maxItems = options?.maxItems ?? 3;
  const threshold = options?.threshold ?? 0.5;

  if (items.length === 0) {
    return { selected: [], usedLaya: false, latencyMs: 0 };
  }

  const trimmedUser = userText.trim().slice(0, 420);
  const states = items.map(
    (item) => `User message: ${trimmedUser}\nSaved note: ${item.summary.slice(0, 220)}`
  );

  const res = await getManager().request(
    {
      op: "predict_batch",
      states,
      questions: CONTEXT_RELEVANCE_QUESTIONS,
      batchSize: 8,
    },
    MAX_CONTEXT_TIMEOUT_MS
  );

  if (!res || !res.ok || !Array.isArray(res.results) || res.results.length !== items.length) {
    return {
      selected: items.slice(0, Math.min(2, maxItems)),
      usedLaya: false,
      latencyMs: 0,
    };
  }

  const scored = items
    .map((item, idx) => ({
      item,
      prob: readNoul(res.results![idx]?.relevant),
    }))
    .filter((entry) => entry.prob >= threshold)
    .sort((a, b) => b.prob - a.prob)
    .slice(0, maxItems)
    .map((entry) => entry.item);

  return {
    selected: scored,
    usedLaya: true,
    latencyMs: typeof res.latencyMs === "number" ? Math.round(res.latencyMs) : 0,
  };
}
