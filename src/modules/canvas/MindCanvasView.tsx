"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Check,
  Compass,
  Feather,
  Flower2,
  Layers,
  Link2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Redo2,
  Scan,
  Sparkles,
  StickyNote,
  Trash2,
  Undo2,
  Waves,
  X,
} from "lucide-react";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import { CanvasEdgesLayer, type WorldBounds } from "./CanvasEdgesLayer";
import { CanvasInspectorDrawer } from "./CanvasInspectorDrawer";
import { CanvasNodeCard } from "./CanvasNodeCard";
import {
  buildStarterCanvas,
  computeZoneFrames,
  createNodeFromEpiphany,
  createNodeFromPattern,
  createNodeFromPulse,
  createNodeFromSkill,
  createNodeFromWin,
  findOpenSpotNear,
  layoutConstellation,
  loadCanvasDocument,
  loadJourneyCanvasSources,
  refreshCanvasNodesFromSources,
  resolveCardOverlaps,
  saveCanvasDocument,
} from "./canvasStore";
import {
  CANVAS_CARD_WIDTH,
  EDGE_RELATION_LIST,
  EDGE_RELATION_META,
  estimateNodeHeight,
  type CanvasDocument,
  type CanvasEdge,
  type CanvasEdgeRelation,
  type CanvasNode,
  type CanvasNoteTint,
  type CanvasViewport,
  type JourneyCanvasSources,
} from "./types";

const MIN_ZOOM = 0.38;
const MAX_ZOOM = 1.8;
const MAX_HISTORY = 30;
const CULL_BUFFER_PX = 360;

type TrayTab = "patterns" | "epiphanies" | "wins" | "skills" | "pulses";

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function MindCanvasView({ active = true }: { active?: boolean }) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldLayerRef = useRef<HTMLDivElement | null>(null);
  const zoomBadgeRef = useRef<HTMLSpanElement | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vpCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vpRafRef = useRef<number | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const pendingDragPosRef = useRef<{ nodeId: string; x: number; y: number } | null>(null);
  const latestDocRef = useRef<CanvasDocument | null>(null);

  const [loading, setLoading] = useState(true);
  const [stageSize, setStageSize] = useState({ width: 960, height: 640 });
  const [sources, setSources] = useState<JourneyCanvasSources>({
    patterns: [],
    epiphanies: [],
    wins: [],
    pulses: [],
    skillScores: {},
  });

  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<CanvasEdge[]>([]);
  const [viewport, setViewport] = useState<CanvasViewport>({ x: 0, y: 0, zoom: 0.92 });
  const viewportRef = useRef<CanvasViewport>(viewport);
  viewportRef.current = viewport;

  const nodesRef = useRef<CanvasNode[]>(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef<CanvasEdge[]>(edges);
  edgesRef.current = edges;

  // Undo / redo history
  const [past, setPast] = useState<{ nodes: CanvasNode[]; edges: CanvasEdge[] }[]>([]);
  const [future, setFuture] = useState<{ nodes: CanvasNode[]; edges: CanvasEdge[] }[]>([]);

  // Interactive selection & modes
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [draftThread, setDraftThread] = useState<{
    fromId: string;
    toX: number;
    toY: number;
  } | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);

  // Subtle ambient traveling glow on a random connection every ~5-8s
  const [ambientPulse, setAmbientPulse] = useState<{ edgeId: string; seq: number } | null>(
    null
  );
  const lastPulsedEdgeRef = useRef<string | null>(null);

  const [trayOpen, setTrayOpen] = useState(false);
  const [trayTab, setTrayTab] = useState<TrayTab>("patterns");
  const [showZones, setShowZones] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [savedPulse, setSavedPulse] = useState(false);

  // Pointer drag/pan/pinch refs
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const interactionRef = useRef<
    | { type: "none" }
    | {
        type: "pan";
        pointerId: number;
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
      }
    | {
        type: "pinch";
        startDist: number;
        startMidX: number;
        startMidY: number;
        origX: number;
        origY: number;
        origZoom: number;
      }
    | {
        type: "drag-node";
        pointerId: number;
        nodeId: string;
        wasSelectedBefore: boolean;
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
        moved: boolean;
        historyPushed: boolean;
      }
    | {
        type: "connect";
        pointerId: number;
        fromId: string;
      }
  >({ type: "none" });
  const spaceDownRef = useRef(false);

  /**
   * Direct-DOM viewport transform update (zero React re-renders per frame while
   * panning or pinch-zooming for silky 60-120fps motion even with 300+ cards).
   */
  const applyViewportDirect = useCallback((vp: CanvasViewport, commitSoon = true) => {
    viewportRef.current = vp;
    if (vpRafRef.current === null) {
      vpRafRef.current = requestAnimationFrame(() => {
        vpRafRef.current = null;
        const cur = viewportRef.current;
        if (worldLayerRef.current) {
          worldLayerRef.current.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0) scale(${cur.zoom})`;
        }
        if (stageRef.current) {
          const step = Math.max(14, Math.round(28 * cur.zoom));
          stageRef.current.style.backgroundSize = `${step}px ${step}px`;
          stageRef.current.style.backgroundPosition = `${cur.x}px ${cur.y}px`;
        }
        if (zoomBadgeRef.current) {
          zoomBadgeRef.current.textContent = `${Math.round(cur.zoom * 100)}%`;
        }
      });
    }

    if (commitSoon) {
      if (vpCommitTimerRef.current) clearTimeout(vpCommitTimerRef.current);
      vpCommitTimerRef.current = setTimeout(() => {
        setViewport(viewportRef.current);
      }, 110);
    }
  }, []);

  const schedulePersist = useCallback(
    (nextNodes: CanvasNode[], nextEdges: CanvasEdge[], nextViewport: CanvasViewport) => {
      const doc: CanvasDocument = {
        version: 1,
        nodes: nextNodes,
        edges: nextEdges,
        viewport: nextViewport,
        updatedAt: new Date().toISOString(),
      };
      latestDocRef.current = doc;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        saveCanvasDocument(doc);
        setSavedPulse(true);
        setTimeout(() => setSavedPulse(false), 1200);
      }, 550);
    },
    []
  );

  const pushHistory = useCallback(() => {
    setPast((prev) => [
      ...prev.slice(-(MAX_HISTORY - 1)),
      { nodes: nodesRef.current, edges: edgesRef.current },
    ]);
    setFuture([]);
  }, []);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const vp = viewportRef.current;
    return {
      x: (clientX - rect.left - vp.x) / vp.zoom,
      y: (clientY - rect.top - vp.y) / vp.zoom,
    };
  }, []);

  const measureRenderedHeights = useCallback((): Map<string, number> => {
    const map = new Map<string, number>();
    const root = stageRef.current;
    if (!root) return map;
    root.querySelectorAll<HTMLElement>("[data-canvas-node]").forEach((el) => {
      const id = el.getAttribute("data-canvas-node");
      if (id && el.offsetHeight > 0) {
        map.set(id, el.offsetHeight);
      }
    });
    return map;
  }, []);

  const fitAllNodes = useCallback(
    (targetNodes?: CanvasNode[]) => {
      const list = targetNodes ?? nodesRef.current;
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect || list.length === 0) {
        const cx = rect ? rect.width / 2 : 420;
        const cy = rect ? rect.height / 2 : 280;
        const vp = { x: cx, y: cy, zoom: 0.92 };
        applyViewportDirect(vp, false);
        setViewport(vp);
        return;
      }

      const heights = measureRenderedHeights();
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const n of list) {
        const nh = heights.get(n.id) ?? estimateNodeHeight(n);
        if (n.x < minX) minX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.x + CANVAS_CARD_WIDTH > maxX) maxX = n.x + CANVAS_CARD_WIDTH;
        if (n.y + nh > maxY) maxY = n.y + nh;
      }

      const padX = 110;
      const padY = 120;
      const boundsW = Math.max(320, maxX - minX + padX * 2);
      const boundsH = Math.max(260, maxY - minY + padY * 2);
      const zoom = clampZoom(Math.min(1.0, rect.width / boundsW, rect.height / boundsH));
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;
      const nextVp: CanvasViewport = {
        x: Math.round(rect.width / 2 - centerX * zoom),
        y: Math.round(rect.height / 2 - centerY * zoom),
        zoom,
      };
      applyViewportDirect(nextVp, false);
      setViewport(nextVp);
      schedulePersist(list, edgesRef.current, nextVp);
    },
    [applyViewportDirect, measureRenderedHeights, schedulePersist]
  );

  // Lock page scroll while fullscreen portal is open, and exit fullscreen if tab deactivates
  useEffect(() => {
    if (!active && fullscreen) {
      setFullscreen(false);
    }
  }, [active, fullscreen]);

  useEffect(() => {
    if (!fullscreen || typeof document === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [fullscreen]);

  // Track stage container size via ResizeObserver for accurate viewport frustum culling
  // and keep the user's current focal center smoothly anchored when toggling fullscreen
  const prevStageSizeRef = useRef<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const nextW = Math.round(r.width);
        const nextH = Math.round(r.height);
        const prev = prevStageSizeRef.current;
        if (prev && (prev.width !== nextW || prev.height !== nextH)) {
          const dx = Math.round((nextW - prev.width) / 2);
          const dy = Math.round((nextH - prev.height) / 2);
          if (dx !== 0 || dy !== 0) {
            const cur = viewportRef.current;
            const shifted: CanvasViewport = {
              x: cur.x + dx,
              y: cur.y + dy,
              zoom: cur.zoom,
            };
            applyViewportDirect(shifted, false);
            setViewport(shifted);
          }
        }
        prevStageSizeRef.current = { width: nextW, height: nextH };
        setStageSize({ width: nextW, height: nextH });
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, fullscreen, active, applyViewportDirect]);

  // Initial load: hydrate real Journey items + saved canvas in parallel
  useEffect(() => {
    let activeMount = true;
    Promise.all([loadJourneyCanvasSources(), loadCanvasDocument()])
      .then(([src, savedDoc]) => {
        if (!activeMount) return;
        setSources(src);
        const baseDoc = savedDoc
          ? refreshCanvasNodesFromSources(savedDoc, src)
          : buildStarterCanvas(src);
        const deoverlapped = resolveCardOverlaps(baseDoc.nodes);
        const resolved: CanvasDocument = {
          ...baseDoc,
          nodes: deoverlapped.nodes,
        };
        setNodes(resolved.nodes);
        setEdges(resolved.edges);
        if (
          savedDoc?.viewport &&
          !deoverlapped.changed &&
          (savedDoc.viewport.x !== 0 || savedDoc.viewport.y !== 0)
        ) {
          applyViewportDirect(savedDoc.viewport, false);
          setViewport(savedDoc.viewport);
        } else {
          requestAnimationFrame(() => fitAllNodes(resolved.nodes));
        }
        if (!savedDoc || deoverlapped.changed) {
          saveCanvasDocument(resolved);
        }
      })
      .finally(() => {
        if (activeMount) setLoading(false);
      });

    return () => {
      activeMount = false;
      if (vpRafRef.current !== null) cancelAnimationFrame(vpRafRef.current);
      if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current);
      if (vpCommitTimerRef.current) clearTimeout(vpCommitTimerRef.current);
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        if (latestDocRef.current) saveCanvasDocument(latestDocRef.current);
      }
    };
  }, [applyViewportDirect, fitAllNodes]);

  // Subtle ambient traveling light-pulse along a random connection every ~5-8s
  useEffect(() => {
    if (!active || loading || edges.length === 0) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let clearTimer: ReturnType<typeof setTimeout> | null = null;
    let seq = 0;
    let cancelled = false;

    const scheduleNext = (delayMs: number) => {
      timer = setTimeout(() => {
        if (cancelled) return;
        const canAnimate =
          typeof document !== "undefined" &&
          document.visibilityState === "visible" &&
          interactionRef.current.type === "none" &&
          edgesRef.current.length > 0;

        if (canAnimate) {
          const list = edgesRef.current;
          const pool =
            list.length > 1
              ? list.filter((e) => e.id !== lastPulsedEdgeRef.current)
              : list;
          const picked = pool[Math.floor(Math.random() * pool.length)];
          if (picked) {
            lastPulsedEdgeRef.current = picked.id;
            seq += 1;
            setAmbientPulse({ edgeId: picked.id, seq });
            if (clearTimer) clearTimeout(clearTimer);
            clearTimer = setTimeout(() => {
              if (!cancelled) setAmbientPulse(null);
            }, 3100);
          }
        }
        // Calm, irregular organic interval (5.2s to 8.4s) so it feels alive, never mechanical
        scheduleNext(5200 + Math.floor(Math.random() * 3200));
      }, delayMs);
    };

    scheduleNext(2600);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (clearTimer) clearTimeout(clearTimer);
    };
  }, [active, loading, edges.length]);

  // Cursor-centered zoom & smooth trackpad pan on wheel (zero React re-render per frame!)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !active) return;

    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement | null)?.closest("[data-canvas-ui]")) return;
      e.preventDefault();

      const vp = viewportRef.current;
      let nextVp: CanvasViewport;
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;
        const factor = Math.exp(-e.deltaY * 0.0028);
        const nextZoom = clampZoom(vp.zoom * factor);
        const worldX = (cursorX - vp.x) / vp.zoom;
        const worldY = (cursorY - vp.y) / vp.zoom;
        nextVp = {
          x: cursorX - worldX * nextZoom,
          y: cursorY - worldY * nextZoom,
          zoom: nextZoom,
        };
      } else {
        nextVp = {
          x: vp.x - e.deltaX,
          y: vp.y - e.deltaY,
          zoom: vp.zoom,
        };
      }
      applyViewportDirect(nextVp, true);
      schedulePersist(nodesRef.current, edgesRef.current, nextVp);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [active, loading, fullscreen, applyViewportDirect, schedulePersist]);

  const handleUndo = useCallback(() => {
    setPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [
        { nodes: nodesRef.current, edges: edgesRef.current },
        ...f.slice(0, MAX_HISTORY - 1),
      ]);
      setNodes(previous.nodes);
      setEdges(previous.edges);
      schedulePersist(previous.nodes, previous.edges, viewportRef.current);
      sfx.tick(480);
      return prev.slice(0, -1);
    });
  }, [schedulePersist]);

  const handleRedo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setPast((p) => [
        ...p.slice(-(MAX_HISTORY - 1)),
        { nodes: nodesRef.current, edges: edgesRef.current },
      ]);
      setNodes(next.nodes);
      setEdges(next.edges);
      schedulePersist(next.nodes, next.edges, viewportRef.current);
      sfx.tick(560);
      return prev.slice(1);
    });
  }, [schedulePersist]);

  const removeNode = useCallback(
    (nodeId: string) => {
      pushHistory();
      const nextNodes = nodesRef.current.filter((n) => n.id !== nodeId);
      const nextEdges = edgesRef.current.filter(
        (e) => e.fromId !== nodeId && e.toId !== nodeId
      );
      setNodes(nextNodes);
      setEdges(nextEdges);
      if (selectedNodeId === nodeId) setSelectedNodeId(null);
      if (inspectedNodeId === nodeId) setInspectedNodeId(null);
      schedulePersist(nextNodes, nextEdges, viewportRef.current);
      sfx.tick(420);
      showCalmToast({
        message: "Removed from canvas",
        tone: "calm",
        undo: {
          onUndo: () => handleUndo(),
        },
      });
    },
    [handleUndo, inspectedNodeId, pushHistory, schedulePersist, selectedNodeId]
  );

  const removeEdge = useCallback(
    (edgeId: string) => {
      pushHistory();
      const nextEdges = edgesRef.current.filter((e) => e.id !== edgeId);
      setEdges(nextEdges);
      if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
      schedulePersist(nodesRef.current, nextEdges, viewportRef.current);
      sfx.tick(420);
    },
    [pushHistory, schedulePersist, selectedEdgeId]
  );

  // Keyboard shortcuts (paused automatically when another Journey tab is active)
  useEffect(() => {
    if (!active) return;
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (e.code === "Space") {
        spaceDownRef.current = true;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (e.key === "Escape") {
        if (inspectedNodeId) {
          setInspectedNodeId(null);
          return;
        }
        if (trayOpen) {
          setTrayOpen(false);
          return;
        }
        if (selectedNodeId || selectedEdgeId || connectMode || connectSourceId) {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setConnectMode(false);
          setConnectSourceId(null);
          setDraftThread(null);
          return;
        }
        if (fullscreen) setFullscreen(false);
        return;
      }
      if ((e.key === "Enter" || e.key === "i" || e.key === "I") && selectedNodeId) {
        if (!e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          setInspectedNodeId((prev) => (prev === selectedNodeId ? null : selectedNodeId));
          sfx.tick(520);
        }
        return;
      }
      if (e.key === "f" || e.key === "F") {
        if (!e.metaKey && !e.ctrlKey && !e.altKey) {
          fitAllNodes();
          sfx.tick(520);
        }
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        if (selectedEdgeId) {
          e.preventDefault();
          removeEdge(selectedEdgeId);
        } else if (selectedNodeId) {
          e.preventDefault();
          removeNode(selectedNodeId);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceDownRef.current = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    active,
    connectMode,
    connectSourceId,
    fitAllNodes,
    fullscreen,
    handleRedo,
    handleUndo,
    inspectedNodeId,
    removeEdge,
    removeNode,
    selectedEdgeId,
    selectedNodeId,
    trayOpen,
  ]);

  const createEdge = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      const exists = edgesRef.current.some(
        (e) =>
          (e.fromId === fromId && e.toId === toId) ||
          (e.fromId === toId && e.toId === fromId)
      );
      if (exists) return;

      const from = nodesRef.current.find((n) => n.id === fromId);
      const to = nodesRef.current.find((n) => n.id === toId);
      let relation: CanvasEdgeRelation = "mirrors";
      if (from?.kind === "epiphany" || to?.kind === "epiphany") relation = "teaches";
      if (from?.kind === "skill" || to?.kind === "win") relation = "grows";
      if (from?.kind === "pattern" && to?.kind === "pulse") relation = "sparks";
      if ((from?.kind === "epiphany" || from?.kind === "skill") && to?.kind === "pattern") {
        relation = "soothes";
      }

      pushHistory();
      const newEdge: CanvasEdge = {
        id: makeId("edge"),
        fromId,
        toId,
        relation,
      };
      const nextEdges = [...edgesRef.current, newEdge];
      setEdges(nextEdges);
      setSelectedEdgeId(newEdge.id);
      setSelectedNodeId(null);
      schedulePersist(nodesRef.current, nextEdges, viewportRef.current);
      sfx.chime();
    },
    [pushHistory, schedulePersist]
  );

  const beginPinchFromPointers = useCallback(() => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return;
    const [p1, p2] = pts;
    const dist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    const vp = viewportRef.current;
    setDraggingNodeId(null);
    setDraftThread(null);
    interactionRef.current = {
      type: "pinch",
      startDist: dist,
      startMidX: midX,
      startMidY: midY,
      origX: vp.x,
      origY: vp.y,
      origZoom: vp.zoom,
    };
  }, []);

  // Pointer handlers on the canvas stage (supports 1-finger pan/drag + 2-finger pinch-to-zoom)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-canvas-ui]")) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stageRef.current?.setPointerCapture?.(e.pointerId);

    if (activePointersRef.current.size >= 2) {
      beginPinchFromPointers();
      return;
    }

    setSelectedNodeId(null);
    setInspectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectSourceId(null);
    setDraftThread(null);
    interactionRef.current = {
      type: "pan",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: viewportRef.current.x,
      origY: viewportRef.current.y,
    };
  };

  const handleNodePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, nodeId: string) => {
      if (spaceDownRef.current || e.button === 1) return;
      e.stopPropagation();
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      stageRef.current?.setPointerCapture?.(e.pointerId);

      // If a second finger touches down on a card while panning/dragging, seamlessly enter pinch-to-zoom
      if (activePointersRef.current.size >= 2) {
        beginPinchFromPointers();
        return;
      }

      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node) return;
      const wasSelectedBefore = selectedNodeId === nodeId;
      setSelectedNodeId(nodeId);
      setInspectedNodeId((prev) => (prev ? nodeId : null));
      setSelectedEdgeId(null);
      interactionRef.current = {
        type: "drag-node",
        pointerId: e.pointerId,
        nodeId,
        wasSelectedBefore,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: node.x,
        origY: node.y,
        moved: false,
        historyPushed: false,
      };
    },
    [beginPinchFromPointers, selectedNodeId]
  );

  const handleInspectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setInspectedNodeId(nodeId);
    setSelectedEdgeId(null);
    sfx.tick(540);
  }, []);

  /** Smoothly pans & centers the canvas onto a specific card (accounting for the right inspector panel) */
  const focusOnNode = useCallback(
    (nodeId: string) => {
      const target = nodesRef.current.find((n) => n.id === nodeId);
      const rect = stageRef.current?.getBoundingClientRect();
      if (!target || !rect) return;

      const heights = measureRenderedHeights();
      const nh = heights.get(target.id) ?? estimateNodeHeight(target);
      const vp = viewportRef.current;
      const targetZoom = clampZoom(Math.max(vp.zoom, 0.92));
      const inspectorReserve = rect.width >= 760 ? 360 : 0;
      const visibleCenterX = (rect.width - inspectorReserve) / 2;
      const visibleCenterY = rect.height / 2;
      const nextVp: CanvasViewport = {
        x: Math.round(visibleCenterX - (target.x + CANVAS_CARD_WIDTH / 2) * targetZoom),
        y: Math.round(visibleCenterY - (target.y + nh / 2) * targetZoom),
        zoom: targetZoom,
      };
      applyViewportDirect(nextVp, false);
      setViewport(nextVp);
      setSelectedNodeId(nodeId);
      setInspectedNodeId(nodeId);
      setSelectedEdgeId(null);
      schedulePersist(nodesRef.current, edgesRef.current, nextVp);
      sfx.tick(540);
    },
    [applyViewportDirect, measureRenderedHeights, schedulePersist]
  );

  const handleStartConnectFromInspector = useCallback((nodeId: string) => {
    setConnectMode(true);
    setConnectSourceId(nodeId);
    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
    sfx.tick(560);
  }, []);

  const handleStartConnect = useCallback(
    (e: React.PointerEvent, nodeId: string) => {
      e.stopPropagation();
      const pt = screenToWorld(e.clientX, e.clientY);
      setConnectSourceId(nodeId);
      setSelectedEdgeId(null);
      setDraftThread({ fromId: nodeId, toX: pt.x, toY: pt.y });
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      interactionRef.current = { type: "connect", pointerId: e.pointerId, fromId: nodeId };
      stageRef.current?.setPointerCapture?.(e.pointerId);
      sfx.tick(580);
    },
    [screenToWorld]
  );

  const handleCompleteConnect = useCallback(
    (targetId: string) => {
      if (connectSourceId && connectSourceId !== targetId) {
        createEdge(connectSourceId, targetId);
        setConnectSourceId(null);
        setDraftThread(null);
        setConnectMode(false);
        return;
      }
      if (connectMode) {
        setConnectSourceId(targetId);
        sfx.tick(560);
      }
    },
    [connectMode, connectSourceId, createEdge]
  );

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const inter = interactionRef.current;
    if (inter.type === "none") return;

    if (inter.type === "pinch") {
      const pts = Array.from(activePointersRef.current.values());
      const rect = stageRef.current?.getBoundingClientRect();
      if (pts.length < 2 || !rect) return;
      const [p1, p2] = pts;
      const dist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const nextZoom = clampZoom(inter.origZoom * (dist / inter.startDist));
      const worldX = (inter.startMidX - rect.left - inter.origX) / inter.origZoom;
      const worldY = (inter.startMidY - rect.top - inter.origY) / inter.origZoom;
      const nextVp: CanvasViewport = {
        x: midX - rect.left - worldX * nextZoom,
        y: midY - rect.top - worldY * nextZoom,
        zoom: nextZoom,
      };
      applyViewportDirect(nextVp, false);
      return;
    }

    if (inter.type === "pan") {
      if (inter.pointerId !== e.pointerId) return;
      const nextVp: CanvasViewport = {
        x: inter.origX + (e.clientX - inter.startClientX),
        y: inter.origY + (e.clientY - inter.startClientY),
        zoom: viewportRef.current.zoom,
      };
      applyViewportDirect(nextVp, false);
      return;
    }

    if (inter.type === "drag-node") {
      if (inter.pointerId !== e.pointerId) return;
      const screenMove = Math.hypot(
        e.clientX - inter.startClientX,
        e.clientY - inter.startClientY
      );
      const dragThreshold = e.pointerType === "touch" ? 7 : 2;
      if (!inter.moved && screenMove < dragThreshold) return;
      const dx = (e.clientX - inter.startClientX) / viewportRef.current.zoom;
      const dy = (e.clientY - inter.startClientY) / viewportRef.current.zoom;
      if (!inter.historyPushed) {
        pushHistory();
        inter.historyPushed = true;
        setDraggingNodeId(inter.nodeId);
      }
      inter.moved = true;
      pendingDragPosRef.current = {
        nodeId: inter.nodeId,
        x: Math.round(inter.origX + dx),
        y: Math.round(inter.origY + dy),
      };
      // Coalesce to 1 React update per animation frame for smooth 60fps dragging
      if (dragRafRef.current === null) {
        dragRafRef.current = requestAnimationFrame(() => {
          dragRafRef.current = null;
          const pending = pendingDragPosRef.current;
          if (!pending) return;
          setNodes((prev) =>
            prev.map((n) =>
              n.id === pending.nodeId ? { ...n, x: pending.x, y: pending.y } : n
            )
          );
        });
      }
      return;
    }

    if (inter.type === "connect") {
      if (inter.pointerId !== e.pointerId) return;
      const pt = screenToWorld(e.clientX, e.clientY);
      setDraftThread({ fromId: inter.fromId, toX: pt.x, toY: pt.y });
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (stageRef.current?.hasPointerCapture?.(e.pointerId)) {
      stageRef.current.releasePointerCapture(e.pointerId);
    }

    const inter = interactionRef.current;
    if (inter.type === "none") return;

    if (inter.type === "pinch") {
      setViewport(viewportRef.current);
      schedulePersist(nodesRef.current, edgesRef.current, viewportRef.current);
      // If one finger remains on screen, seamlessly hand off to 1-finger pan without jumping
      const remaining = Array.from(activePointersRef.current.entries());
      if (remaining.length === 1) {
        const [remId, remPt] = remaining[0];
        interactionRef.current = {
          type: "pan",
          pointerId: remId,
          startClientX: remPt.x,
          startClientY: remPt.y,
          origX: viewportRef.current.x,
          origY: viewportRef.current.y,
        };
      } else if (remaining.length === 0) {
        interactionRef.current = { type: "none" };
      }
      return;
    }

    if (inter.type === "connect") {
      const elUnder = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const nodeEl = elUnder?.closest("[data-canvas-node]") as HTMLElement | null;
      const targetId = nodeEl?.getAttribute("data-canvas-node");
      if (targetId && targetId !== inter.fromId) {
        createEdge(inter.fromId, targetId);
      }
      setDraftThread(null);
      setConnectSourceId(null);
    } else if (inter.type === "drag-node") {
      setDraggingNodeId(null);
      if (inter.moved) {
        schedulePersist(nodesRef.current, edgesRef.current, viewportRef.current);
      } else if (e.pointerType === "touch" && inter.wasSelectedBefore) {
        // On touchscreens, tapping an already-selected card cleanly opens its full details
        setInspectedNodeId(inter.nodeId);
        sfx.tick(540);
      }
    } else if (inter.type === "pan") {
      setViewport(viewportRef.current);
      schedulePersist(nodesRef.current, edgesRef.current, viewportRef.current);
    }

    interactionRef.current = { type: "none" };
  };

  const handleStagePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (stageRef.current?.hasPointerCapture?.(e.pointerId)) {
      stageRef.current.releasePointerCapture(e.pointerId);
    }
    if (activePointersRef.current.size === 0) {
      setDraggingNodeId(null);
      setDraftThread(null);
      if (interactionRef.current.type === "pan" || interactionRef.current.type === "pinch") {
        setViewport(viewportRef.current);
      }
      interactionRef.current = { type: "none" };
    }
  };

  const addStickyNoteAt = useCallback(
    (worldX?: number, worldY?: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      const vp = viewportRef.current;
      const preferredX =
        typeof worldX === "number"
          ? worldX - CANVAS_CARD_WIDTH / 2
          : ((rect ? rect.width / 2 : 420) - vp.x) / vp.zoom - CANVAS_CARD_WIDTH / 2;
      const preferredY =
        typeof worldY === "number"
          ? worldY - 60
          : ((rect ? rect.height / 2 : 260) - vp.y) / vp.zoom - 70;

      const draftNote: CanvasNode = {
        id: makeId("note"),
        kind: "note",
        x: Math.round(preferredX),
        y: Math.round(preferredY),
        title: "New thought",
        body: "Double-click to write freely...",
        tint: "oat",
      };
      const spot =
        typeof worldX === "number"
          ? { x: Math.round(preferredX), y: Math.round(preferredY) }
          : findOpenSpotNear(
              nodesRef.current,
              preferredX,
              preferredY,
              draftNote,
              measureRenderedHeights()
            );
      const note: CanvasNode = { ...draftNote, x: spot.x, y: spot.y };

      pushHistory();
      const nextNodes = [...nodesRef.current, note];
      setNodes(nextNodes);
      setSelectedNodeId(note.id);
      setSelectedEdgeId(null);
      schedulePersist(nextNodes, edgesRef.current, vp);
      sfx.tick(580);
    },
    [measureRenderedHeights, pushHistory, schedulePersist]
  );

  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-canvas-node],[data-canvas-ui]")) return;
    const pt = screenToWorld(e.clientX, e.clientY);
    addStickyNoteAt(pt.x, pt.y);
  };

  const handleUpdateNote = useCallback(
    (
      nodeId: string,
      patch: { title?: string; body?: string; tint?: CanvasNoteTint }
    ) => {
      pushHistory();
      const nextNodes = nodesRef.current.map((n) =>
        n.id === nodeId ? { ...n, ...patch } : n
      );
      setNodes(nextNodes);
      schedulePersist(nextNodes, edgesRef.current, viewportRef.current);
      sfx.tick(540);
    },
    [pushHistory, schedulePersist]
  );

  const handleUpdateEdge = useCallback(
    (edgeId: string, patch: { relation?: CanvasEdgeRelation; label?: string }) => {
      pushHistory();
      const nextEdges = edgesRef.current.map((e) =>
        e.id === edgeId ? { ...e, ...patch } : e
      );
      setEdges(nextEdges);
      schedulePersist(nodesRef.current, nextEdges, viewportRef.current);
      sfx.tick(540);
    },
    [pushHistory, schedulePersist]
  );

  const addJourneyNode = useCallback(
    (node: CanvasNode) => {
      const rect = stageRef.current?.getBoundingClientRect();
      const vp = viewportRef.current;
      const cx = ((rect ? rect.width / 2 : 420) - vp.x) / vp.zoom - CANVAS_CARD_WIDTH / 2;
      const cy = ((rect ? rect.height / 2 : 260) - vp.y) / vp.zoom - 70;
      const openSpot = findOpenSpotNear(
        nodesRef.current,
        cx,
        cy,
        node,
        measureRenderedHeights()
      );
      const placed: CanvasNode = {
        ...node,
        x: openSpot.x,
        y: openSpot.y,
      };

      pushHistory();
      const nextNodes = [...nodesRef.current, placed];
      setNodes(nextNodes);
      setSelectedNodeId(placed.id);
      schedulePersist(nextNodes, edgesRef.current, vp);
      sfx.chime();
    },
    [measureRenderedHeights, pushHistory, schedulePersist]
  );

  const handleTidyConstellation = () => {
    if (nodesRef.current.length === 0) return;
    pushHistory();
    const heights = measureRenderedHeights();
    const tidied = layoutConstellation(nodesRef.current, heights);
    setNodes(tidied);
    requestAnimationFrame(() => fitAllNodes(tidied));
    sfx.chime();
  };

  const zoomStep = (delta: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const vp = viewportRef.current;
    const cx = rect ? rect.width / 2 : 420;
    const cy = rect ? rect.height / 2 : 260;
    const nextZoom = clampZoom(vp.zoom + delta);
    const worldX = (cx - vp.x) / vp.zoom;
    const worldY = (cy - vp.y) / vp.zoom;
    const nextVp: CanvasViewport = {
      x: cx - worldX * nextZoom,
      y: cy - worldY * nextZoom,
      zoom: nextZoom,
    };
    applyViewportDirect(nextVp, false);
    setViewport(nextVp);
    schedulePersist(nodesRef.current, edgesRef.current, nextVp);
    sfx.tick(delta > 0 ? 560 : 480);
  };

  const nodesById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const placedRefKeys = useMemo(
    () => new Set(nodes.filter((n) => n.refId).map((n) => `${n.kind}:${n.refId}`)),
    [nodes]
  );

  // Buffered world-space frustum bounds for future-proof scaling to 300+ cards
  const visibleBounds = useMemo<WorldBounds | null>(() => {
    if (stageSize.width <= 0 || stageSize.height <= 0) return null;
    const pad = CULL_BUFFER_PX / Math.max(0.25, viewport.zoom);
    return {
      minX: -viewport.x / viewport.zoom - pad,
      maxX: (stageSize.width - viewport.x) / viewport.zoom + pad,
      minY: -viewport.y / viewport.zoom - pad,
      maxY: (stageSize.height - viewport.y) / viewport.zoom + pad,
    };
  }, [stageSize.height, stageSize.width, viewport.x, viewport.y, viewport.zoom]);

  const visibleNodes = useMemo(() => {
    if (!visibleBounds || nodes.length <= 24) return nodes;
    return nodes.filter((n) => {
      if (
        n.id === selectedNodeId ||
        n.id === inspectedNodeId ||
        n.id === draggingNodeId ||
        n.id === connectSourceId
      ) {
        return true;
      }
      const nh = estimateNodeHeight(n);
      return (
        n.x + CANVAS_CARD_WIDTH >= visibleBounds.minX &&
        n.x <= visibleBounds.maxX &&
        n.y + nh >= visibleBounds.minY &&
        n.y <= visibleBounds.maxY
      );
    });
  }, [connectSourceId, draggingNodeId, inspectedNodeId, nodes, selectedNodeId, visibleBounds]);

  // Connected neighbor set for soft focus highlighting
  const activeNeighborIds = useMemo(() => {
    const focusId = selectedNodeId || inspectedNodeId;
    if (!focusId) return null;
    const set = new Set<string>([focusId]);
    for (const e of edges) {
      if (e.fromId === focusId) set.add(e.toId);
      if (e.toId === focusId) set.add(e.fromId);
    }
    return set;
  }, [edges, inspectedNodeId, selectedNodeId]);

  const inspectedNode = inspectedNodeId ? nodesById.get(inspectedNodeId) ?? null : null;

  const inspectedConnections = useMemo(() => {
    if (!inspectedNodeId) return [];
    const list: { edge: CanvasEdge; node: CanvasNode; direction: "out" | "in" }[] = [];
    for (const edge of edges) {
      if (edge.fromId === inspectedNodeId) {
        const other = nodesById.get(edge.toId);
        if (other) list.push({ edge, node: other, direction: "out" });
      } else if (edge.toId === inspectedNodeId) {
        const other = nodesById.get(edge.fromId);
        if (other) list.push({ edge, node: other, direction: "in" });
      }
    }
    return list;
  }, [edges, inspectedNodeId, nodesById]);

  const selectedEdge = selectedEdgeId
    ? edges.find((e) => e.id === selectedEdgeId) ?? null
    : null;

  // Defer zone frame recalculation while actively dragging a single node
  const stableZoneFramesRef = useRef(computeZoneFrames(nodes));
  const zoneFrames = useMemo(() => {
    if (draggingNodeId) return stableZoneFramesRef.current;
    const next = computeZoneFrames(nodes);
    stableZoneFramesRef.current = next;
    return next;
  }, [draggingNodeId, nodes]);

  if (loading) {
    return <div className="h-[68vh] min-h-[520px] rounded-3xl mirror-shimmer" />;
  }

  const dotStep = Math.max(14, Math.round(28 * viewport.zoom));

  const canvasViewport = (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-[130] flex flex-col bg-black/75 backdrop-blur-md p-3 sm:p-5"
          : "space-y-4"
      }
    >
      {!fullscreen && (
        <div className="hidden sm:block space-y-1">
          <h1 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-tight">
            Mind Canvas
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Arrange your patterns, epiphanies, skills, and small wins in one calm space - double-click any card to read full details, double-click empty space to add a note, or drag from a card&apos;s edge dot to connect.
          </p>
        </div>
      )}

      {/* Infinite Canvas Viewport */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerCancel}
        onDoubleClick={handleStageDoubleClick}
        style={{
          backgroundImage:
            "radial-gradient(circle, var(--border-strong) 1px, transparent 1px)",
          backgroundSize: `${dotStep}px ${dotStep}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        }}
        className={`relative w-full overflow-hidden touch-none select-none bg-[var(--bg-obsidian)] ${
          fullscreen
            ? "flex-1 min-h-0 rounded-3xl border border-[var(--border-strong)] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.75)]"
            : "h-[calc(100dvh-10.25rem)] min-h-[420px] sm:h-[70vh] sm:min-h-[540px] max-h-[820px] rounded-3xl border border-[var(--border-subtle)]"
        } ${connectMode ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
      >
        {/* World-Space Layer (Single GPU translate3d + scale transform updated via rAF) */}
        <div
          ref={worldLayerRef}
          style={{
            transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
            transformOrigin: "0 0",
          }}
          className="absolute top-0 left-0 will-change-transform"
        >
          {/* Optional whisper-quiet Inner World <-> Outer World spatial landmarks */}
          {showZones && (
            <div className="pointer-events-none" aria-hidden>
              {zoneFrames.map((zone) => (
                <div
                  key={zone.id}
                  style={{
                    left: zone.x,
                    top: zone.y,
                    width: zone.width,
                    height: zone.height,
                  }}
                  className={`absolute rounded-[40px] border border-dashed overflow-hidden transition-all duration-300 ${zone.toneClass}`}
                >
                  <div
                    className={`px-6 pt-4 text-[11px] uppercase tracking-[0.14em] truncate max-w-full ${zone.labelClass}`}
                  >
                    {zone.label}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Smooth Cubic Bezier Connection Layer + Infrequent Traveling Glow */}
          <CanvasEdgesLayer
            nodesById={nodesById}
            edges={edges}
            visibleBounds={visibleBounds}
            selectedEdgeId={selectedEdgeId}
            selectedNodeId={selectedNodeId}
            ambientPulse={ambientPulse}
            draftThread={draftThread}
            onSelectEdge={(edgeId) => {
              setSelectedEdgeId(edgeId);
              setSelectedNodeId(null);
              sfx.tick(520);
            }}
          />

          {/* Frustum-Culled Memoized Node Cards */}
          {visibleNodes.map((node) => {
            const dimmed =
              activeNeighborIds !== null && !activeNeighborIds.has(node.id);
            return (
              <CanvasNodeCard
                key={node.id}
                node={node}
                selected={selectedNodeId === node.id}
                inspected={inspectedNodeId === node.id}
                dimmed={dimmed}
                isConnectSource={connectSourceId === node.id}
                isConnectTarget={
                  Boolean(draftThread && draftThread.fromId !== node.id) ||
                  Boolean(connectMode && connectSourceId && connectSourceId !== node.id)
                }
                connectMode={connectMode}
                onPointerDownNode={handleNodePointerDown}
                onInspectNode={handleInspectNode}
                onStartConnect={handleStartConnect}
                onCompleteConnect={handleCompleteConnect}
                onUpdateNote={handleUpdateNote}
                onRemove={removeNode}
              />
            );
          })}
        </div>

        {/* Top-Left Subtle Status / Connect Hint */}
        <div
          data-canvas-ui
          className="absolute top-3.5 left-3.5 z-30 flex flex-wrap items-center gap-2"
        >
          {connectMode && (
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-[var(--bg-elevated)]/95 px-3.5 py-1.5 text-xs text-emerald-200 shadow-lg backdrop-blur-md">
              <Link2 className="h-3.5 w-3.5" />
              <span>
                {connectSourceId
                  ? "Now tap the second card to link them"
                  : "Tap a starting card to connect"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setConnectMode(false);
                  setConnectSourceId(null);
                  setDraftThread(null);
                }}
                className="text-zinc-400 hover:text-zinc-100 ml-1 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Top-Center Selected Edge Meaning Popover */}
        <AnimatePresence>
          {selectedEdge && (
            <motion.div
              data-canvas-ui
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl sm:rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-2.5 sm:px-3 py-1.5 shadow-xl backdrop-blur-md max-w-[calc(100%-1.5rem)]"
            >
              {EDGE_RELATION_LIST.map((rel) => {
                const meta = EDGE_RELATION_META[rel];
                const activeRel = selectedEdge.relation === rel;
                return (
                  <button
                    key={rel}
                    type="button"
                    title={meta.description}
                    onClick={() => handleUpdateEdge(selectedEdge.id, { relation: rel })}
                    className={`rounded-full px-2.5 py-1 text-[11px] border transition cursor-pointer ${
                      activeRel
                        ? meta.pillClass
                        : "border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]"
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
              <span className="h-3.5 w-px bg-[var(--border-subtle)] mx-0.5" />
              <button
                type="button"
                onClick={() => removeEdge(selectedEdge.id)}
                title="Remove connection"
                className="rounded-full p-1 text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top-Right Compact View Toggles */}
        <div
          data-canvas-ui
          className="absolute top-3.5 right-3.5 z-30 flex items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => {
              setShowZones((v) => !v);
              sfx.tick(500);
            }}
            title="Toggle Inner / Outer World guide zones"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] transition cursor-pointer backdrop-blur-md ${
              showZones
                ? "border-[var(--border-strong)] bg-[var(--bg-elevated)]/90 text-zinc-200"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-zinc-500 hover:text-zinc-200"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Zones</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFullscreen((v) => !v);
              sfx.tick(540);
            }}
            title={fullscreen ? "Exit fullscreen (Esc)" : "Expand canvas"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 text-zinc-300 hover:text-zinc-50 hover:border-[var(--border-strong)] transition cursor-pointer backdrop-blur-md"
          >
            {fullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Slide-In Card Details Inspector (Right Side - Full Un-Truncated Content + Walkable Connections) */}
        <AnimatePresence>
          {inspectedNode && (
            <CanvasInspectorDrawer
              node={inspectedNode}
              sources={sources}
              connected={inspectedConnections}
              onClose={() => {
                setInspectedNodeId(null);
                sfx.tick(440);
              }}
              onFocusNode={focusOnNode}
              onStartConnectFromInspector={handleStartConnectFromInspector}
              onSelectEdge={(edgeId) => {
                setSelectedEdgeId(edgeId);
                sfx.tick(520);
              }}
              onUpdateNote={handleUpdateNote}
              onRemove={removeNode}
            />
          )}
        </AnimatePresence>

        {/* Slide-In Journey Tray ("+ From Journey") */}
        <AnimatePresence>
          {trayOpen && (
            <motion.aside
              data-canvas-ui
              initial={{ x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -24, opacity: 0 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="absolute top-14 left-3 right-3 sm:right-auto sm:left-3.5 bottom-20 z-30 sm:w-80 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 shadow-2xl backdrop-blur-md flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
                <span className="text-xs font-medium text-zinc-100">
                  Add from your Journey
                </span>
                <button
                  type="button"
                  onClick={() => setTrayOpen(false)}
                  className="rounded-lg p-1 text-zinc-500 hover:text-zinc-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1 px-3 py-2 border-b border-[var(--border-subtle)] overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: "patterns", label: "Patterns", icon: Feather },
                    { id: "epiphanies", label: "Epiphanies", icon: BookOpen },
                    { id: "wins", label: "Wins", icon: Flower2 },
                    { id: "skills", label: "Skills", icon: Sparkles },
                    { id: "pulses", label: "Moments", icon: Waves },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const activeTab = trayTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTrayTab(t.id);
                        sfx.tick(500);
                      }}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] whitespace-nowrap transition cursor-pointer ${
                        activeTab
                          ? "bg-zinc-100 text-zinc-950 font-medium"
                          : "text-zinc-400 hover:text-zinc-100"
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {trayTab === "patterns" &&
                  (sources.patterns.length > 0 ? (
                    sources.patterns.map((p) => {
                      const placed = placedRefKeys.has(`pattern:${p.id}`);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={placed}
                          onClick={() => addJourneyNode(createNodeFromPattern(p, 0, 0))}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3 py-2.5 text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-default flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-100 line-clamp-2">
                              {p.title}
                            </div>
                            {p.gentleAnchor && (
                              <div className="text-[11px] text-zinc-500 line-clamp-1 mt-0.5">
                                {p.gentleAnchor}
                              </div>
                            )}
                          </div>
                          {placed ? (
                            <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0 mt-0.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-zinc-500 p-2">No patterns saved yet.</p>
                  ))}

                {trayTab === "epiphanies" &&
                  (sources.epiphanies.length > 0 ? (
                    sources.epiphanies.map((e) => {
                      const placed = placedRefKeys.has(`epiphany:${e.id}`);
                      return (
                        <button
                          key={e.id}
                          type="button"
                          disabled={placed}
                          onClick={() => addJourneyNode(createNodeFromEpiphany(e, 0, 0))}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3 py-2.5 text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-default flex items-start justify-between gap-2"
                        >
                          <div className="text-xs text-zinc-100 line-clamp-2 leading-snug">
                            {e.insight}
                          </div>
                          {placed ? (
                            <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0 mt-0.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-zinc-500 p-2">No epiphanies saved yet.</p>
                  ))}

                {trayTab === "wins" &&
                  (sources.wins.length > 0 ? (
                    sources.wins.map((w) => {
                      const placed = placedRefKeys.has(`win:${w.id}`);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          disabled={placed}
                          onClick={() => addJourneyNode(createNodeFromWin(w, 0, 0))}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3 py-2.5 text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-default flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs text-zinc-100 line-clamp-2">{w.title}</div>
                            <div className="text-[10px] text-zinc-500 mt-0.5">{w.winDate}</div>
                          </div>
                          {placed ? (
                            <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0 mt-0.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-zinc-500 p-2">No small wins saved yet.</p>
                  ))}

                {trayTab === "skills" &&
                  ASSESSMENT_DIMENSIONS.map((d) => {
                    const placed = placedRefKeys.has(`skill:${d.id}`);
                    const score = sources.skillScores[d.id];
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={placed}
                        onClick={() => addJourneyNode(createNodeFromSkill(d.id, score, 0, 0))}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3 py-2.5 text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-default flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-medium text-zinc-100">{d.shortLabel}</div>
                          <div className="text-[10px] text-zinc-500">
                            {typeof score === "number" ? `Latest Deep Reflection: ${score}%` : d.label}
                          </div>
                        </div>
                        {placed ? (
                          <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                        ) : (
                          <Plus className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}

                {trayTab === "pulses" &&
                  (sources.pulses.length > 0 ? (
                    sources.pulses.slice(0, 12).map((c) => {
                      const placed = placedRefKeys.has(`pulse:${c.id}`);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={placed}
                          onClick={() => addJourneyNode(createNodeFromPulse(c, 0, 0))}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3 py-2.5 text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-default flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs text-zinc-100 line-clamp-1">
                              {(c.feelingWords || []).slice(0, 3).join(" · ") || c.entryDate}
                            </div>
                            <div className="text-[10px] text-zinc-500 line-clamp-1 mt-0.5">
                              {c.restraintWin || c.journalText || c.triggerText || c.entryDate}
                            </div>
                          </div>
                          {placed ? (
                            <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0 mt-0.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-zinc-500 p-2">No pulses logged yet.</p>
                  ))}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Floating Saved Toast (Zero Layout Shift) */}
        <AnimatePresence>
          {savedPulse && (
            <motion.div
              data-canvas-ui
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute bottom-16 right-4 z-30 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-[var(--bg-elevated)]/95 px-3 py-1.5 text-[11px] font-medium text-emerald-200 shadow-lg backdrop-blur-md"
            >
              <Check className="h-3 w-3 text-emerald-300" />
              Saved
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Floating Figma-Style Calm Toolbar */}
        <div
          data-canvas-ui
          className={`absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-2 py-1.5 shadow-2xl backdrop-blur-md max-w-[calc(100%-1rem)] overflow-x-auto no-scrollbar ${
            fullscreen
              ? "bottom-[max(0.875rem,env(safe-area-inset-bottom))] lg:bottom-4"
              : "bottom-3 sm:bottom-4"
          }`}
        >
          <button
            type="button"
            onClick={() => addStickyNoteAt()}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3 py-1.5 text-xs font-medium transition cursor-pointer"
          >
            <StickyNote className="h-3.5 w-3.5" />
            <span>Note</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTrayOpen((v) => !v);
              sfx.tick(520);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
              trayOpen
                ? "bg-white/[0.12] text-zinc-50 font-medium"
                : "text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-50"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Journey</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConnectMode((v) => !v);
              setConnectSourceId(null);
              setDraftThread(null);
              sfx.tick(540);
            }}
            title="Connect two cards with a thread"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
              connectMode
                ? "bg-emerald-500/20 text-emerald-200 font-medium"
                : "text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-50"
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Connect</span>
          </button>

          <span className="h-4 w-px bg-[var(--border-subtle)] mx-0.5" />

          <button
            type="button"
            onClick={handleTidyConstellation}
            title="Arrange into a clean Inner <-> Outer constellation"
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-50 transition cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-300/85" />
            <span className="hidden md:inline">Tidy</span>
          </button>

          <button
            type="button"
            onClick={() => {
              fitAllNodes();
              sfx.tick(500);
            }}
            title="Fit all cards in view (F)"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-50 transition cursor-pointer"
          >
            <Scan className="h-3.5 w-3.5" />
          </button>

          <span className="hidden sm:block h-4 w-px bg-[var(--border-subtle)] mx-0.5" />

          <div className="hidden sm:flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => zoomStep(-0.15)}
              aria-label="Zoom out"
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 cursor-pointer"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span
              ref={zoomBadgeRef}
              className="w-10 text-center font-mono text-[11px] text-zinc-400 tabular-nums"
            >
              {Math.round(viewport.zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomStep(0.15)}
              aria-label="Zoom in"
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <span className="h-4 w-px bg-[var(--border-subtle)] mx-0.5" />

          <button
            type="button"
            disabled={past.length === 0}
            onClick={handleUndo}
            title="Undo (Cmd/Ctrl+Z)"
            aria-label="Undo"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 transition cursor-pointer disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={future.length === 0}
            onClick={handleRedo}
            title="Redo (Cmd/Ctrl+Shift+Z)"
            aria-label="Redo"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 transition cursor-pointer disabled:opacity-30"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  if (fullscreen && typeof document !== "undefined") {
    return (
      <>
        <div className="space-y-4" aria-hidden>
          <div className="h-14" />
          <div className="h-[70vh] min-h-[540px] max-h-[820px] rounded-3xl border border-[var(--border-subtle)] bg-white/[0.015]" />
        </div>
        {createPortal(canvasViewport, document.body)}
      </>
    );
  }

  return canvasViewport;
}
