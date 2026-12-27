"use client";

import { safeSetLocalStorage } from "@/lib/storageHealth";
import { emitLocalMutation } from "@/lib/syncEvents";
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
import {
  CANVAS_CARD_WIDTH,
  estimateNodeHeight,
  type CanvasDocument,
  type CanvasEdge,
  type CanvasNode,
  type JourneyCanvasSources,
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

export interface ZoneFrame {
  id: "inner" | "bridge" | "outer";
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  toneClass: string;
  labelClass: string;
}

const ZONE_CARD_GAP_Y = 28;
const ZONE_SUBGROUP_GAP_Y = 42;
const ZONE_SUBCOL_GAP_X = 30;
const ZONE_CHANNEL_GAP_X = 118;
const ZONE_PAD_X = 34;
const ZONE_HEADER_H = 56;
const ZONE_PAD_BOTTOM = 34;

const STAGE_PRIORITY: Record<string, number> = {
  tender: 0,
  noticing: 1,
  softening: 2,
};

function getNodeHeight(node: CanvasNode, measured?: Map<string, number>): number {
  const est = estimateNodeHeight(node);
  const dom = measured?.get(node.id);
  return dom && dom > 60 ? Math.max(Math.ceil(dom), est - 24) : est;
}

function getZoneId(node: CanvasNode): "inner" | "bridge" | "outer" {
  if (node.kind === "pattern" || node.kind === "pulse") return "inner";
  if (node.kind === "epiphany" || node.kind === "note") return "bridge";
  return "outer";
}

/**
 * Arranges canvas nodes into 3 visually balanced, overlap-free zones:
 * - Left (Inner World): Patterns grouped cleanly above Moments
 * - Center (The Bridge): Epiphanies grouped cleanly above Notes
 * - Right (Outer World): Core Skills grouped cleanly above Small Wins
 * Zones with 4+ cards wrap into 2 neat side-by-side columns, all 3 zones share
 * a consistent top baseline and balanced horizontal width for a calm triptych look.
 */
export function layoutConstellation(
  nodes: CanvasNode[],
  measuredHeights?: Map<string, number>
): CanvasNode[] {
  if (nodes.length === 0) return nodes;

  const patterns = nodes
    .filter((n) => n.kind === "pattern")
    .sort((a, b) => (STAGE_PRIORITY[a.stage || "tender"] ?? 1) - (STAGE_PRIORITY[b.stage || "tender"] ?? 1));
  const pulses = nodes.filter((n) => n.kind === "pulse");

  const epiphanies = nodes
    .filter((n) => n.kind === "epiphany")
    .sort((a, b) => (b.tendedCount ?? 0) - (a.tendedCount ?? 0));
  const notes = nodes.filter((n) => n.kind === "note");

  const skills = nodes
    .filter((n) => n.kind === "skill")
    .sort((a, b) => (a.score ?? 100) - (b.score ?? 100));
  const wins = nodes.filter((n) => n.kind === "win");

  const zoneGroups: { id: "inner" | "bridge" | "outer"; primary: CanvasNode[]; secondary: CanvasNode[] }[] = [
    { id: "inner", primary: patterns, secondary: pulses },
    { id: "bridge", primary: epiphanies, secondary: notes },
    { id: "outer", primary: skills, secondary: wins },
  ];

  // If any zone uses 2 columns, give all zones with 3+ items 2 columns so the triptych feels balanced
  const anyTwoCol = zoneGroups.some((z) => z.primary.length + z.secondary.length >= 4);

  interface PlacedZone {
    id: "inner" | "bridge" | "outer";
    contentWidth: number;
    height: number;
    items: { id: string; lx: number; ly: number }[];
  }

  const placedZones: PlacedZone[] = zoneGroups.map(({ id, primary, secondary }) => {
    const all = [...primary, ...secondary];
    if (all.length === 0) {
      return { id, contentWidth: CANVAS_CARD_WIDTH, height: 240, items: [] };
    }

    const useTwoCols = all.length >= 4 || (anyTwoCol && all.length >= 3);
    if (!useTwoCols) {
      const items: { id: string; lx: number; ly: number }[] = [];
      let cursorY = 0;

      primary.forEach((node, idx) => {
        if (idx > 0) cursorY += ZONE_CARD_GAP_Y;
        items.push({ id: node.id, lx: 0, ly: cursorY });
        cursorY += getNodeHeight(node, measuredHeights);
      });

      if (primary.length > 0 && secondary.length > 0) {
        cursorY += ZONE_SUBGROUP_GAP_Y;
      }

      secondary.forEach((node, idx) => {
        if (idx > 0) cursorY += ZONE_CARD_GAP_Y;
        items.push({ id: node.id, lx: 0, ly: cursorY });
        cursorY += getNodeHeight(node, measuredHeights);
      });

      return { id, contentWidth: CANVAS_CARD_WIDTH, height: cursorY, items };
    }

    // 2 balanced columns inside the zone (shortest-column placement per subgroup)
    const colY = [0, 0];
    const items: { id: string; lx: number; ly: number }[] = [];

    const placeBatch = (batch: CanvasNode[]) => {
      for (const node of batch) {
        const col = colY[0] <= colY[1] ? 0 : 1;
        const y = colY[col] === 0 ? 0 : colY[col] + ZONE_CARD_GAP_Y;
        items.push({
          id: node.id,
          lx: col * (CANVAS_CARD_WIDTH + ZONE_SUBCOL_GAP_X),
          ly: y,
        });
        colY[col] = y + getNodeHeight(node, measuredHeights);
      }
    };

    placeBatch(primary);
    if (primary.length > 0 && secondary.length > 0) {
      const barrier = Math.max(colY[0], colY[1]) + (ZONE_SUBGROUP_GAP_Y - ZONE_CARD_GAP_Y);
      colY[0] = barrier;
      colY[1] = barrier;
    }
    placeBatch(secondary);

    return {
      id,
      contentWidth: CANVAS_CARD_WIDTH * 2 + ZONE_SUBCOL_GAP_X,
      height: Math.max(colY[0], colY[1]),
      items,
    };
  });

  // Give all 3 zones equal slot width so the three groups feel symmetrical & calm
  const slotWidth = Math.max(
    CANVAS_CARD_WIDTH,
    ...placedZones.map((z) => z.contentWidth)
  );
  const maxZoneHeight = Math.max(240, ...placedZones.map((z) => z.height));
  const sharedTopY = -Math.round(maxZoneHeight / 2);

  const totalWidth =
    slotWidth * placedZones.length +
    ZONE_CHANNEL_GAP_X * (placedZones.length - 1);

  const coords = new Map<string, { x: number; y: number }>();
  let cursorX = -Math.round(totalWidth / 2);

  for (const z of placedZones) {
    // Center single-column zones horizontally inside their uniform slot width
    const innerOffsetX = Math.round((slotWidth - z.contentWidth) / 2);
    for (const item of z.items) {
      coords.set(item.id, {
        x: Math.round(cursorX + innerOffsetX + item.lx),
        y: Math.round(sharedTopY + item.ly),
      });
    }
    cursorX += slotWidth + ZONE_CHANNEL_GAP_X;
  }

  return nodes.map((n) => {
    const pos = coords.get(n.id);
    return pos ? { ...n, x: pos.x, y: pos.y } : n;
  });
}

/**
 * Checks whether any two nodes overlap in world coordinates and gently pushes
 * overlapping cards apart vertically without scrambling a deliberate user layout.
 */
export function resolveCardOverlaps(
  nodes: CanvasNode[],
  measuredHeights?: Map<string, number>
): { nodes: CanvasNode[]; changed: boolean } {
  if (nodes.length < 2) return { nodes, changed: false };
  const marginX = 24;
  const marginY = 26;

  const copy = nodes.map((n) => ({ ...n }));
  let changed = false;

  // Sort top-to-bottom so lower cards shift downward cleanly
  const order = copy
    .map((n, idx) => ({ idx, y: n.y, x: n.x }))
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((o) => o.idx);

  for (let pass = 0; pass < 4; pass++) {
    let passMoved = false;
    for (let i = 0; i < order.length; i++) {
      const a = copy[order[i]];
      const ah = getNodeHeight(a, measuredHeights);
      for (let j = i + 1; j < order.length; j++) {
        const b = copy[order[j]];
        const bh = getNodeHeight(b, measuredHeights);
        const overlapX =
          a.x < b.x + CANVAS_CARD_WIDTH + marginX &&
          a.x + CANVAS_CARD_WIDTH + marginX > b.x;
        const overlapY =
          a.y < b.y + bh + marginY &&
          a.y + ah + marginY > b.y;
        if (overlapX && overlapY) {
          b.y = Math.round(a.y + ah + marginY);
          changed = true;
          passMoved = true;
        }
      }
    }
    if (!passMoved) break;
  }

  return { nodes: copy, changed };
}

/**
 * Computes symmetrical, equal-height soft background frames for Inner World,
 * The Bridge, and Outer World so group containers feel visually balanced and
 * header labels never overflow outside their frames.
 */
export function computeZoneFrames(
  nodes: CanvasNode[],
  measuredHeights?: Map<string, number>
): ZoneFrame[] {
  const specs: {
    id: "inner" | "bridge" | "outer";
    label: string;
    toneClass: string;
    labelClass: string;
  }[] = [
    {
      id: "inner",
      label: "Inner World · Patterns & Moments",
      toneClass: "border-rose-300/14 bg-rose-500/[0.015]",
      labelClass: "text-rose-200/45",
    },
    {
      id: "bridge",
      label: "The Bridge · Epiphanies & Notes",
      toneClass: "border-emerald-300/14 bg-emerald-500/[0.015]",
      labelClass: "text-emerald-200/45",
    },
    {
      id: "outer",
      label: "Outer World · Skills & Wins",
      toneClass: "border-amber-200/14 bg-amber-500/[0.015]",
      labelClass: "text-amber-200/45",
    },
  ];

  let globalMinY = Infinity;
  let globalMaxY = -Infinity;
  for (const n of nodes) {
    const h = getNodeHeight(n, measuredHeights);
    if (n.y < globalMinY) globalMinY = n.y;
    if (n.y + h > globalMaxY) globalMaxY = n.y + h;
  }
  const hasNodes = Number.isFinite(globalMinY);
  const sharedTop = hasNodes ? Math.round(globalMinY - ZONE_HEADER_H) : -260;
  const sharedHeight = hasNodes
    ? Math.max(420, Math.round(globalMaxY - globalMinY + ZONE_HEADER_H + ZONE_PAD_BOTTOM))
    : 520;

  // Measure natural horizontal span of each zone first
  const rawBounds = specs.map((spec) => {
    const members = nodes.filter((n) => getZoneId(n) === spec.id);
    if (members.length === 0) return { spec, members, minX: 0, maxX: 0, hasMembers: false };
    let minX = Infinity;
    let maxX = -Infinity;
    for (const m of members) {
      if (m.x < minX) minX = m.x;
      if (m.x + CANVAS_CARD_WIDTH > maxX) maxX = m.x + CANVAS_CARD_WIDTH;
    }
    return { spec, members, minX, maxX, hasMembers: true };
  });

  // Minimum safe width so even a 1-column zone fits its uppercase header label comfortably
  const MIN_FRAME_WIDTH = Math.max(410, CANVAS_CARD_WIDTH + ZONE_PAD_X * 2);
  const widestActive = rawBounds.reduce((max, b) => {
    if (!b.hasMembers) return max;
    return Math.max(max, Math.round(b.maxX - b.minX + ZONE_PAD_X * 2));
  }, MIN_FRAME_WIDTH);

  // Build frames while ensuring adjacent zone boxes never touch or overlap each other
  const frames: ZoneFrame[] = [];
  for (let i = 0; i < rawBounds.length; i++) {
    const b = rawBounds[i];
    if (b.hasMembers) {
      const contentW = Math.round(b.maxX - b.minX + ZONE_PAD_X * 2);
      const center = (b.minX + b.maxX) / 2;
      // Target symmetrical width, capped only if needed to avoid touching a neighboring zone
      let width = Math.max(contentW, widestActive);
      const prev = i > 0 ? rawBounds[i - 1] : null;
      const next = i < rawBounds.length - 1 ? rawBounds[i + 1] : null;
      const minGap = 28;
      if (prev?.hasMembers) {
        const maxLeftReach = center - (prev.maxX + ZONE_PAD_X + minGap);
        if (maxLeftReach > contentW / 2) {
          width = Math.min(width, Math.floor(maxLeftReach * 2));
        }
      }
      if (next?.hasMembers) {
        const maxRightReach = next.minX - ZONE_PAD_X - minGap - center;
        if (maxRightReach > contentW / 2) {
          width = Math.min(width, Math.floor(maxRightReach * 2));
        }
      }
      width = Math.max(contentW, MIN_FRAME_WIDTH, width);
      frames.push({
        id: b.spec.id,
        label: b.spec.label,
        x: Math.round(center - width / 2),
        y: sharedTop,
        width,
        height: sharedHeight,
        toneClass: b.spec.toneClass,
        labelClass: b.spec.labelClass,
      });
    } else {
      const fallbackCenters = [-widestActive - 56, 0, widestActive + 56];
      const width = widestActive;
      frames.push({
        id: b.spec.id,
        label: b.spec.label,
        x: Math.round(fallbackCenters[i] - width / 2),
        y: sharedTop,
        width,
        height: sharedHeight,
        toneClass: b.spec.toneClass,
        labelClass: b.spec.labelClass,
      });
    }
  }

  return frames;
}

/**
 * Finds a clean, non-overlapping spot for a newly added card near a preferred point.
 */
export function findOpenSpotNear(
  nodes: CanvasNode[],
  preferredX: number,
  preferredY: number,
  newNode: CanvasNode,
  measuredHeights?: Map<string, number>
): { x: number; y: number } {
  const newH = getNodeHeight(newNode, measuredHeights);
  const padX = 24;
  const padY = 26;

  const collides = (cx: number, cy: number) =>
    nodes.some((n) => {
      const nh = getNodeHeight(n, measuredHeights);
      return (
        cx < n.x + CANVAS_CARD_WIDTH + padX &&
        cx + CANVAS_CARD_WIDTH + padX > n.x &&
        cy < n.y + nh + padY &&
        cy + newH + padY > n.y
      );
    });

  if (!collides(preferredX, preferredY)) {
    return { x: Math.round(preferredX), y: Math.round(preferredY) };
  }

  // Spiral outward cleanly in grid steps until an open spot is found
  const stepX = CANVAS_CARD_WIDTH + 34;
  const stepY = 190;
  for (let ring = 1; ring <= 6; ring++) {
    const candidates: [number, number][] = [
      [preferredX, preferredY + ring * stepY],
      [preferredX, preferredY - ring * stepY],
      [preferredX + ring * stepX, preferredY],
      [preferredX - ring * stepX, preferredY],
      [preferredX + ring * stepX, preferredY + ring * stepY],
      [preferredX - ring * stepX, preferredY + ring * stepY],
    ];
    for (const [cx, cy] of candidates) {
      if (!collides(cx, cy)) return { x: Math.round(cx), y: Math.round(cy) };
    }
  }

  return { x: Math.round(preferredX), y: Math.round(preferredY + 220) };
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
  emitLocalMutation();
  if (!isWebMode()) {
    void fetch("/api/canvas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ canvas: stamped }),
    }).catch(() => {});
  }
}
