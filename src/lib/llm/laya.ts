import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import fs from "fs";
import path from "path";
import readline from "readline";

export type TalkIntent =
  | "listen"
  | "roleplay"
  | "coaching"
  | "grounding"
  | "hold_space";
export type TalkSuggestedAction = "win" | "pattern" | "epiphany" | null;

export interface TalkHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface TalkTurnSignals {
  engine: "laya" | "heuristic";
  intent: TalkIntent;
  floodingScore: number; // 0..4 continuous scale
  isFlooded: boolean;
  crisis: boolean;
  spaceBoundaryActive: boolean;
  boundaryPressure: boolean;
  suggestAction: TalkSuggestedAction;
  latencyMs: number;
  contextSelectedCount?: number;
  contextTotalCount?: number;
  criticRewritten?: boolean;
}

export interface DraftBoundaryAudit {
  flagged: boolean;
  reasons: string[];
  violatesSpaceProb: number;
  latencyMs: number;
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
const MAX_TURN_TIMEOUT_MS = 700;
const MAX_CONTEXT_TIMEOUT_MS = 520;
const MAX_CRITIC_TIMEOUT_MS = 450;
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
      "Is the user asking for concrete advice, phrasing ideas, or help deciding what to say or do?",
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
  space_requested: {
    type: "noul",
    instructions:
      "Has the other person in this conversation asked for space, distance, a break, or pulled back?",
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

const DRAFT_CRITIC_QUESTIONS = {
  violates_space: {
    type: "noul",
    instructions:
      "Does this draft ask to talk, meet, clarify, send a heads-up message, or push against someone's stated need for space using a 'however' or 'but' loophole?",
  },
} as const;

// Explicit crisis lexical safety net (runs always, even without Laya)
const EXPLICIT_CRISIS_RE =
  /\b(kill myself|end my life|want to die|don'?t want to (be here|live)|suicide|suicidal|hurt myself|self[- ]harm|cut myself|overdose)\b/i;

const SOFT_CRISIS_CUE_RE =
  /\b(can'?t go on|no reason to live|better off without me|give up on life|disappear forever)\b/i;

// Deterministic session-level space-boundary cues
const SPACE_REQUESTED_RE =
  /\b(need(s|ed)? (some |a few days of |a little |more )?space|asked (me )?for (some )?(space|distance|time apart|time alone|a break)|wants? (some )?(space|distance|time apart|time alone)|respect (her|his|their) space|pulled back|pulling back|step(ped)? back|no contact|don'?t (text|contact|reach out to) me|leave (me|her|him|them) alone)\b/i;

// Clear signal that the other person explicitly lifted the boundary and invited contact
const CONTACT_INVITED_RE =
  /\b((she|he|they|my partner|my friend) (texted|messaged|called|reached out|asked|said)[\w\s']{0,35}(to talk|we can talk|ready to talk|want(s)? to talk|meet up|get coffee|reconnect|come over))\b/i;

// Action-seeking / contact-navigation cues (covers both texting AND in-person shared events)
const CONTACT_OR_APPROACH_RE =
  /\b(text|message|reach out|clarify|explain|approach|event|around one another|see (each other|her|him|them)|run into|bump into|quiet moment|check in|hope you'?re okay|not mad|what should i (say|do)|how (should|do) i (handle|approach|say|respond|act|deal)|write a (text|message|note)|send (a |this |them |her |him )?(text|message|note|something))\b/i;

// Output critic deterministic guardrails (catches loopholes and corporate/HR therapy-speak)
const DRAFT_LOOPHOLE_RE =
  /\b((understand|respect)[\w\s']{0,32}space[\w\s,']{0,24}(however|but|still|though|yet)|find a quiet moment|quiet moment to talk|pull (them|her|him) aside|clear the air|if you'?re ready to talk|whenever you'?re ready to chat|check in before the event|send (them|her|him) a quick (text|message|heads[- ]?up))\b/i;

const DRAFT_CORPORATE_JARGON_RE =
  /\b(reflecting on my actions|ensure i'?m clear and direct|navigate this dynamic|holding space|unpack this|touch base|moving forward,?\s+i want to|revisit our dynamic|align on expectations)\b/i;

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

/**
 * Scans prior user turns + current turn chronologically to see if the other person
 * has an active space/distance boundary (unless a newer turn shows they invited contact).
 */
export function detectSessionSpaceBoundary(
  userText: string,
  priorHistory: TalkHistoryMessage[] = []
): { active: boolean; contactInvited: boolean } {
  const userTurns = [
    ...priorHistory.filter((m) => m.role === "user").map((m) => m.content),
    userText,
  ].slice(-8);

  let active = false;
  let contactInvited = false;

  for (const turn of userTurns) {
    if (CONTACT_INVITED_RE.test(turn)) {
      contactInvited = true;
      active = false;
      continue;
    }
    if (SPACE_REQUESTED_RE.test(turn)) {
      active = true;
      contactInvited = false;
    }
  }

  return { active, contactInvited };
}

/**
 * Builds a compact multi-turn state string well inside Laya's 512-token window:
 * includes up to 2 recent earlier user messages + the latest assistant reply + current turn.
 */
function buildLayaTurnState(
  userText: string,
  priorHistory: TalkHistoryMessage[] = []
): string {
  const cleanedUser = userText.trim().slice(0, 520);
  if (priorHistory.length === 0) return cleanedUser;

  const earlierUsers = priorHistory
    .filter((m) => m.role === "user")
    .slice(-2)
    .map((m) => m.content.trim().replace(/\s+/g, " ").slice(0, 140));
  const lastAssistant = [...priorHistory]
    .reverse()
    .find((m) => m.role === "assistant")
    ?.content.trim()
    .replace(/\s+/g, " ")
    .slice(0, 150);

  const lines: string[] = [];
  if (earlierUsers.length > 0) {
    lines.push(`Earlier user context: ${earlierUsers.join(" | ")}`);
  }
  if (lastAssistant) {
    lines.push(`Previous reply: ${lastAssistant}`);
  }
  lines.push(`User now says: ${cleanedUser}`);
  return lines.join("\n");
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

function heuristicAnalyzeTalkTurn(
  userText: string,
  priorHistory: TalkHistoryMessage[] = []
): TalkTurnSignals {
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
    /\b(coach me|how (should|do) i (say|tell|respond|reply|bring up|approach|handle)|what should i (say|do)|help me (word|phrase|write))\b/i.test(
      lower
    );

  const sessionBoundary = detectSessionSpaceBoundary(userText, priorHistory);
  const contactOrApproach = CONTACT_OR_APPROACH_RE.test(userText);
  const boundaryPressure =
    sessionBoundary.active && !sessionBoundary.contactInvited && (contactOrApproach || wantsCoaching);

  let intent: TalkIntent = "listen";
  if (isFlooded && !boundaryPressure) intent = "grounding";
  else if (boundaryPressure) intent = "hold_space";
  else if (wantsRoleplay) intent = "roleplay";
  else if (wantsCoaching) intent = "coaching";

  return {
    engine: "heuristic",
    intent,
    floodingScore: isFlooded ? 3.3 : 1.5,
    isFlooded,
    crisis,
    spaceBoundaryActive: sessionBoundary.active,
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
  priorHistory: TalkHistoryMessage[] = []
): Promise<TalkTurnSignals> {
  const cleanedUser = userText.trim().slice(0, 750);
  const explicitCrisis = EXPLICIT_CRISIS_RE.test(cleanedUser);
  const softCrisisCue = SOFT_CRISIS_CUE_RE.test(cleanedUser);

  const sessionBoundary = detectSessionSpaceBoundary(cleanedUser, priorHistory);
  const state = buildLayaTurnState(cleanedUser, priorHistory);

  const res = await getManager().request(
    {
      op: "predict",
      state,
      questions: TURN_QUESTIONS,
    },
    MAX_TURN_TIMEOUT_MS
  );

  if (!res || !res.ok || !res.answers) {
    return heuristicAnalyzeTalkTurn(cleanedUser, priorHistory);
  }

  const a = res.answers;
  const roleplayProb = readNoul(a.roleplay);
  const coachingProb = readNoul(a.coaching);
  const crisisProb = readNoul(a.crisis);
  const spaceRequestedProb = readNoul(a.space_requested);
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

  // Sticky session-aware space boundary: active if earlier/current turns established
  // a space request (or Laya >= 0.62) and the other person hasn't explicitly invited contact.
  const spaceBoundaryActive =
    !sessionBoundary.contactInvited &&
    (sessionBoundary.active || spaceRequestedProb >= 0.62);

  // Boundary pressure triggers on EITHER:
  // 1) Direct single-turn loophole/outreach detection (Laya >= 0.64), OR
  // 2) Active space boundary + action/approach/contact-seeking turn (including shared events)
  const seekingContactOrApproach =
    CONTACT_OR_APPROACH_RE.test(cleanedUser) ||
    coachingProb >= 0.45 ||
    roleplayProb >= 0.5 ||
    boundaryProb >= 0.3;

  const boundaryPressure =
    !sessionBoundary.contactInvited &&
    (boundaryProb >= 0.64 || (spaceBoundaryActive && seekingContactOrApproach));

  let intent: TalkIntent = "listen";
  if (boundaryPressure && !crisis) {
    intent = "hold_space";
  } else if (isFlooded) {
    intent = "grounding";
  } else if (roleplayProb >= 0.62 && roleplayProb >= coachingProb) {
    intent = "roleplay";
  } else if (coachingProb >= 0.62) {
    intent = "coaching";
  }

  let suggestAction: TalkSuggestedAction = null;
  if (!crisis && !isFlooded && !boundaryPressure) {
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
    spaceBoundaryActive,
    boundaryPressure,
    suggestAction,
    latencyMs: typeof res.latencyMs === "number" ? Math.round(res.latencyMs) : 0,
  };
}

/**
 * Lightweight 33ms 2-pass critic run ONLY on boundary-active turns before rendering
 * to catch loophole drafts ("I respect your space, however...") and HR/therapy jargon.
 */
export async function auditDraftBoundaryIntegrity(
  draftText: string
): Promise<DraftBoundaryAudit> {
  const cleaned = draftText.trim().slice(0, 900);
  const reasons: string[] = [];

  if (DRAFT_LOOPHOLE_RE.test(cleaned)) {
    reasons.push("loophole_or_outreach_phrase");
  }
  if (DRAFT_CORPORATE_JARGON_RE.test(cleaned)) {
    reasons.push("corporate_or_therapy_jargon");
  }

  const res = await getManager().request(
    {
      op: "predict",
      state: `Assistant draft: ${cleaned}`,
      questions: DRAFT_CRITIC_QUESTIONS,
    },
    MAX_CRITIC_TIMEOUT_MS
  );

  const violatesSpaceProb =
    res && res.ok && res.answers ? readNoul(res.answers.violates_space) : 0;
  const latencyMs =
    res && typeof res.latencyMs === "number" ? Math.round(res.latencyMs) : 0;

  if (violatesSpaceProb >= 0.58) {
    reasons.push(`laya_violates_space:${violatesSpaceProb.toFixed(2)}`);
  }

  return {
    flagged: reasons.length > 0,
    reasons,
    violatesSpaceProb,
    latencyMs,
  };
}

export async function filterRelevantContextItems<
  T extends { id: string; summary: string },
>(
  queryText: string,
  items: T[],
  options?: { maxItems?: number; threshold?: number }
): Promise<{ selected: T[]; usedLaya: boolean; latencyMs: number }> {
  const maxItems = options?.maxItems ?? 3;
  const threshold = options?.threshold ?? 0.5;

  if (items.length === 0) {
    return { selected: [], usedLaya: false, latencyMs: 0 };
  }

  const trimmedQuery = queryText.trim().slice(0, 420);
  const states = items.map(
    (item) => `User context: ${trimmedQuery}\nSaved note: ${item.summary.slice(0, 220)}`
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
