"use client";

import { safeSetLocalStorage } from "@/lib/storageHealth";
import {
  isWebMode,
  webListCheckIns,
  webListEpiphanies,
  webListSoftSpots,
  webListWins,
} from "@/lib/webStore";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import { loadAssessmentAttempts } from "@/modules/assessment/storage";
import type { DimensionId } from "@/modules/assessment/types";
import { getThemeMeta } from "@/modules/epiphanies/themes";
import type {
  CheckInRecord,
  EpiphanyRecord,
  SmallWinRecord,
  SoftSpotRecord,
} from "@/types/mirror";
import type {
  CanvasDocument,
  CanvasEdge,
  CanvasNode,
  JourneyCanvasSources,
} from "./types";

const LOCAL_STORAGE_KEY = "lovemyself_mind_canvas_v1";

function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createNodeFromPattern(p: SoftSpotRecord, x: number, y: number): CanvasNode {
  return {
    id: uid("pat"),
    kind: "pattern",
    refId: p.id,
    x,
    y,
    title: p.title,
    body: p.gentleAnchor || p.protecting || "",
    stage: p.stage,
    emblem: p.emblem,
    dimension: (p.dimension as DimensionId | null) || undefined,
    tendedCount: p.handledCount,
    lastTendedAt: p.lastHandledAt,
  };
}

export function createNodeFromEpiphany(e: EpiphanyRecord, x: number, y: number): CanvasNode {
  return {
    id: uid("epi"),
    kind: "epiphany",
    refId: e.id,
    x,
    y,
    title: e.insight,
    body: e.context || (e.sourceAuthor ? `- ${e.sourceAuthor}` : ""),
    themeLabel: getThemeMeta(e.theme).shortLabel,
    tendedCount: e.tendedCount ?? 0,
    lastTendedAt: e.lastTendedAt,
    dateLabel: e.entryDate,
  };
}

export function createNodeFromWin(w: SmallWinRecord, x: number, y: number): CanvasNode {
  return {
    id: uid("win"),
    kind: "win",
    refId: w.id,
    x,
    y,
    title: w.title,
    body: w.note || "",
    sticker: w.sticker,
    dateLabel: w.winDate,
  };
}

export function createNodeFromSkill(
  dimId: DimensionId,
  score: number | undefined,
  x: number,
  y: number
): CanvasNode {
  const meta = ASSESSMENT_DIMENSIONS.find((d) => d.id === dimId);
  return {
    id: uid("skl"),
    kind: "skill",
    refId: dimId,
    x,
    y,
    title: meta?.shortLabel || dimId,
    body: meta?.label || "",
    dimension: dimId,
    score,
  };
}

export function createNodeFromPulse(c: CheckInRecord, x: number, y: number): CanvasNode {
  const feelings = (c.feelingWords || []).slice(0, 3).join(" · ");
  const snippet =
    c.restraintWin || c.journalText || c.triggerText || "Quiet daily check-in";
  return {
    id: uid("pls"),
    kind: "pulse",
    refId: c.id,
    x,
    y,
    title: feelings || `Pulse · ${c.entryDate}`,
    body: snippet.slice(0, 140),
    dateLabel: c.entryDate,
    score: c.analysis?.restraint,
  };
}

/**
 * Arranges any set of canvas nodes into a calm, breathing Inner <-> Bridge <-> Outer
 * constellation without overlapping cards.
 */
export function layoutConstellation(nodes: CanvasNode[]): CanvasNode[] {
  const innerNodes = nodes.filter((n) => n.kind === "pattern" || n.kind === "pulse");
  const bridgeNodes = nodes.filter((n) => n.kind === "epiphany" || n.kind === "note");
  const outerNodes = nodes.filter((n) => n.kind === "skill" || n.kind === "win");

  const placed = new Map<string, { x: number; y: number }>();

  const placeColumn = (list: CanvasNode[], baseX: number, staggerX: number) => {
    const spacingY = 166;
    const totalH = (list.length - 1) * spacingY;
    const startY = -totalH / 2 - 58;
    list.forEach((node, idx) => {
      const wave = idx % 2 === 0 ? -staggerX : staggerX;
      placed.set(node.id, {
        x: Math.round(baseX + wave),
        y: Math.round(startY + idx * spacingY),
      });
    });
  };

  placeColumn(innerNodes, -410, 18);
  placeColumn(bridgeNodes, -110, 14);
  placeColumn(outerNodes, 210, 18);

  return nodes.map((n) => {
    const coords = placed.get(n.id);
    return coords ? { ...n, x: coords.x, y: coords.y } : n;
  });
}

/**
 * Builds a warm, personal starter constellation from the user's real Patterns,
 * Epiphanies, Small Wins, and focus Skills on first visit.
 */
export function buildStarterCanvas(sources: JourneyCanvasSources): CanvasDocument {
  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];

  const activePatterns = sources.patterns.filter((p) => !p.archived).slice(0, 4);
  const activeEpiphanies = sources.epiphanies.filter((e) => !e.archived).slice(0, 3);
  const recentWins = sources.wins.slice(0, 3);

  const patternNodes = activePatterns.map((p) => createNodeFromPattern(p, 0, 0));
  const epiphanyNodes = activeEpiphanies.map((e) => createNodeFromEpiphany(e, 0, 0));
  const winNodes = recentWins.map((w) => createNodeFromWin(w, 0, 0));

  // Pick up to 2 relevant skills (linked to patterns or lowest-scoring growth edges)
  const linkedDims = [
    ...new Set(
      activePatterns
        .map((p) => p.dimension)
        .filter((d): d is DimensionId => Boolean(d))
    ),
  ];
  const scoreSortedDims = ASSESSMENT_DIMENSIONS.map((d) => ({
    id: d.id,
    score: sources.skillScores[d.id],
  }))
    .filter((d) => typeof d.score === "number")
    .sort((a, b) => (a.score ?? 100) - (b.score ?? 100))
    .map((d) => d.id);

  const pickedDims = [...new Set([...linkedDims, ...scoreSortedDims])].slice(0, 2);
  const skillNodes = pickedDims.map((d) =>
    createNodeFromSkill(d, sources.skillScores[d], 0, 0)
  );

  nodes.push(...patternNodes, ...epiphanyNodes, ...skillNodes, ...winNodes);

  // If brand-new user has zero entries yet, give them 3 gentle starter sticky notes to play with
  if (nodes.length === 0) {
    const n1: CanvasNode = {
      id: uid("note"),
      kind: "note",
      x: -380,
      y: -70,
      title: "Inner feeling or pattern",
      body: "Double-click anywhere on the canvas to drop a thought, or drag from a dot to connect two cards.",
      tint: "clay",
    };
    const n2: CanvasNode = {
      id: uid("note"),
      kind: "note",
      x: -85,
      y: -70,
      title: "Pause & notice",
      body: "The quiet bridge between what stirs inside you and how you choose to meet the world.",
      tint: "sage",
    };
    const n3: CanvasNode = {
      id: uid("note"),
      kind: "note",
      x: 215,
      y: -70,
      title: "Outer action or small win",
      body: "Add real Patterns, Epiphanies, and Wins anytime from the Journey tray below.",
      tint: "oat",
    };
    nodes.push(n1, n2, n3);
    edges.push(
      { id: uid("edge"), fromId: n2.id, toId: n1.id, relation: "soothes" },
      { id: uid("edge"), fromId: n2.id, toId: n3.id, relation: "grows" }
    );
  } else {
    // Auto-connect patterns to matching skills when a clear link exists
    for (const pNode of patternNodes) {
      if (!pNode.dimension) continue;
      const matchingSkill = skillNodes.find((s) => s.dimension === pNode.dimension);
      if (matchingSkill) {
        edges.push({
          id: uid("edge"),
          fromId: matchingSkill.id,
          toId: pNode.id,
          relation: "soothes",
        });
      }
    }
    // Gently bridge first epiphany to first pattern & first win if present
    if (epiphanyNodes[0] && patternNodes[0]) {
      edges.push({
        id: uid("edge"),
        fromId: epiphanyNodes[0].id,
        toId: patternNodes[0].id,
        relation: "teaches",
      });
    }
    if (epiphanyNodes[0] && winNodes[0]) {
      edges.push({
        id: uid("edge"),
        fromId: epiphanyNodes[0].id,
        toId: winNodes[0].id,
        relation: "grows",
      });
    }
  }

  return {
    version: 1,
    nodes: layoutConstellation(nodes),
    edges,
    viewport: { x: 0, y: 0, zoom: 1 },
    updatedAt: new Date().toISOString(),
  };
}

/** Keeps live titles/scores/tending dots fresh when underlying Journey records evolve */
export function refreshCanvasNodesFromSources(
  doc: CanvasDocument,
  sources: JourneyCanvasSources
): CanvasDocument {
  const patMap = new Map(sources.patterns.map((p) => [p.id, p]));
  const epiMap = new Map(sources.epiphanies.map((e) => [e.id, e]));
  const winMap = new Map(sources.wins.map((w) => [w.id, w]));

  const nodes = doc.nodes.map((n) => {
    if (n.kind === "pattern" && n.refId && patMap.has(n.refId)) {
      const p = patMap.get(n.refId)!;
      return {
        ...n,
        title: p.title,
        body: p.gentleAnchor || p.protecting || n.body,
        stage: p.stage,
        emblem: p.emblem,
        tendedCount: p.handledCount,
        lastTendedAt: p.lastHandledAt,
      };
    }
    if (n.kind === "epiphany" && n.refId && epiMap.has(n.refId)) {
      const e = epiMap.get(n.refId)!;
      return {
        ...n,
        title: e.insight,
        body: e.context || (e.sourceAuthor ? `- ${e.sourceAuthor}` : ""),
        themeLabel: getThemeMeta(e.theme).shortLabel,
        tendedCount: e.tendedCount ?? 0,
        lastTendedAt: e.lastTendedAt,
      };
    }
    if (n.kind === "win" && n.refId && winMap.has(n.refId)) {
      const w = winMap.get(n.refId)!;
      return { ...n, title: w.title, body: w.note || "", sticker: w.sticker };
    }
    if (n.kind === "skill" && n.dimension) {
      const liveScore = sources.skillScores[n.dimension];
      if (typeof liveScore === "number") return { ...n, score: liveScore };
    }
    return n;
  });

  return { ...doc, nodes };
}

export async function loadJourneyCanvasSources(): Promise<JourneyCanvasSources> {
  if (isWebMode()) {
    const attempts = await loadAssessmentAttempts();
    return {
      patterns: webListSoftSpots().filter((s) => !s.archived),
      epiphanies: webListEpiphanies().filter((e) => !e.archived),
      wins: webListWins(),
      pulses: webListCheckIns(20),
      skillScores: attempts[0]?.dimensionScores || {},
    };
  }

  const [patternsRes, epiphaniesRes, winsRes, checkInsRes, attempts] = await Promise.all([
    fetch("/api/soft-spots").then((r) => (r.ok ? r.json() : { softSpots: [] })).catch(() => ({ softSpots: [] })),
    fetch("/api/epiphanies").then((r) => (r.ok ? r.json() : { epiphanies: [] })).catch(() => ({ epiphanies: [] })),
    fetch("/api/wins").then((r) => (r.ok ? r.json() : { wins: [] })).catch(() => ({ wins: [] })),
    fetch("/api/check-ins?limit=20").then((r) => (r.ok ? r.json() : { checkIns: [] })).catch(() => ({ checkIns: [] })),
    loadAssessmentAttempts(),
  ]);

  return {
    patterns: ((patternsRes?.softSpots || []) as SoftSpotRecord[]).filter((s) => !s.archived),
    epiphanies: ((epiphaniesRes?.epiphanies || []) as EpiphanyRecord[]).filter((e) => !e.archived),
    wins: (winsRes?.wins || []) as SmallWinRecord[],
    pulses: (checkInsRes?.checkIns || []) as CheckInRecord[],
    skillScores: attempts[0]?.dimensionScores || {},
  };
}

function readLocalCanvas(): CanvasDocument | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CanvasDocument>;
    if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return null;
    }
    return {
      version: 1,
      nodes: parsed.nodes,
      edges: parsed.edges,
      viewport: parsed.viewport || { x: 0, y: 0, zoom: 1 },
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function loadCanvasDocument(): Promise<CanvasDocument | null> {
  if (isWebMode()) {
    return readLocalCanvas();
  }
  try {
    const res = await fetch("/api/canvas", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { canvas?: CanvasDocument | null };
      if (data?.canvas && Array.isArray(data.canvas.nodes)) {
        safeSetLocalStorage(LOCAL_STORAGE_KEY, JSON.stringify(data.canvas));
        return data.canvas;
      }
    }
  } catch {
    // fallback to local snapshot
  }
  return readLocalCanvas();
}

export function saveCanvasDocument(doc: CanvasDocument): void {
  const stamped: CanvasDocument = { ...doc, updatedAt: new Date().toISOString() };
  safeSetLocalStorage(LOCAL_STORAGE_KEY, JSON.stringify(stamped));
  if (!isWebMode()) {
    void fetch("/api/canvas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ canvas: stamped }),
    }).catch(() => {});
  }
}
