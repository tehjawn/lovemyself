"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import { CanvasEdgesLayer } from "./CanvasEdgesLayer";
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

export function MindCanvasView() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDocRef = useRef<CanvasDocument | null>(null);

  const [loading, setLoading] = useState(true);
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
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [draftThread, setDraftThread] = useState<{
    fromId: string;
    toX: number;
    toY: number;
  } | null>(null);

  const [trayOpen, setTrayOpen] = useState(false);
  const [trayTab, setTrayTab] = useState<TrayTab>("patterns");
  const [showZones, setShowZones] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [savedPulse, setSavedPulse] = useState(false);

  // Pointer drag/pan refs (zero React re-renders per pixel while panning/dragging!)
  const interactionRef = useRef<
    | { type: "none" }
    | {
        type: "pan";
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
      }
    | {
        type: "drag-node";
        nodeId: string;
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
        moved: boolean;
        historyPushed: boolean;
      }
    | {
        type: "connect";
        fromId: string;
      }
  >({ type: "none" });
  const spaceDownRef = useRef(false);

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

  const fitAllNodes = useCallback((targetNodes?: CanvasNode[]) => {
    const list = targetNodes ?? nodesRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || list.length === 0) {
      const cx = rect ? rect.width / 2 : 420;
      const cy = rect ? rect.height / 2 : 280;
      const vp = { x: cx, y: cy, zoom: 0.92 };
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
    setViewport(nextVp);
    schedulePersist(list, edgesRef.current, nextVp);
  }, [measureRenderedHeights, schedulePersist]);

  // Initial load: hydrate real Journey items + saved canvas in parallel
  useEffect(() => {
    let active = true;
    Promise.all([loadJourneyCanvasSources(), loadCanvasDocument()])
      .then(([src, savedDoc]) => {
        if (!active) return;
        setSources(src);
        const baseDoc = savedDoc
          ? refreshCanvasNodesFromSources(savedDoc, src)
          : buildStarterCanvas(src);
        // Ensure any previously overlapping cards settle cleanly without overlap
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
          setViewport(savedDoc.viewport);
        } else {
          // Center cleanly after mount once card heights render
          requestAnimationFrame(() => fitAllNodes(resolved.nodes));
        }
        if (!savedDoc || deoverlapped.changed) {
          saveCanvasDocument(resolved);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        if (latestDocRef.current) saveCanvasDocument(latestDocRef.current);
      }
    };
  }, [fitAllNodes]);

  // Cursor-centered zoom & smooth trackpad pan on wheel
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      // Allow scrolling inside tray panels without intercepting
      if ((e.target as HTMLElement | null)?.closest("[data-canvas-ui]")) return;
      e.preventDefault();

      const vp = viewportRef.current;
      if (e.ctrlKey || e.metaKey) {
        // Pinch-to-zoom or Cmd/Ctrl + scroll zooms smoothly toward cursor
        const rect = el.getBoundingClientRect();
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;
        const factor = Math.exp(-e.deltaY * 0.0028);
        const nextZoom = clampZoom(vp.zoom * factor);
        const worldX = (cursorX - vp.x) / vp.zoom;
        const worldY = (cursorY - vp.y) / vp.zoom;
        const nextVp: CanvasViewport = {
          x: cursorX - worldX * nextZoom,
          y: cursorY - worldY * nextZoom,
          zoom: nextZoom,
        };
        setViewport(nextVp);
        schedulePersist(nodesRef.current, edgesRef.current, nextVp);
      } else {
        // Two-finger trackpad scroll pans freely just like Figma
        const nextVp: CanvasViewport = {
          x: vp.x - e.deltaX,
          y: vp.y - e.deltaY,
          zoom: vp.zoom,
        };
        setViewport(nextVp);
        schedulePersist(nodesRef.current, edgesRef.current, nextVp);
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [loading, schedulePersist]);

  const handleUndo = useCallback(() => {
    setPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [{ nodes: nodesRef.current, edges: edgesRef.current }, ...f.slice(0, MAX_HISTORY - 1)]);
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
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), { nodes: nodesRef.current, edges: edgesRef.current }]);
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
      schedulePersist(nextNodes, nextEdges, viewportRef.current);
      sfx.tick(420);
    },
    [pushHistory, schedulePersist, selectedNodeId]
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

  // Keyboard shortcuts: Space-pan, Cmd+Z undo, Cmd+Shift+Z redo, F fit, Delete remove, Esc cancel
  useEffect(() => {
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
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        setConnectMode(false);
        setConnectSourceId(null);
        setDraftThread(null);
        if (fullscreen) setFullscreen(false);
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
  }, [fitAllNodes, fullscreen, handleRedo, handleUndo, removeEdge, removeNode, selectedEdgeId, selectedNodeId]);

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

  // Pointer handlers on the canvas stage
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-canvas-ui]")) return;
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectSourceId(null);
    setDraftThread(null);
    interactionRef.current = {
      type: "pan",
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: viewportRef.current.x,
      origY: viewportRef.current.y,
    };
    stageRef.current?.setPointerCapture?.(e.pointerId);
  };

  const handleNodePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, nodeId: string) => {
      if (spaceDownRef.current || e.button === 1) return;
      e.stopPropagation();
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node) return;
      setSelectedNodeId(nodeId);
      setSelectedEdgeId(null);
      interactionRef.current = {
        type: "drag-node",
        nodeId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: node.x,
        origY: node.y,
        moved: false,
        historyPushed: false,
      };
      stageRef.current?.setPointerCapture?.(e.pointerId);
    },
    []
  );

  const handleStartConnect = useCallback(
    (e: React.PointerEvent, nodeId: string) => {
      e.stopPropagation();
      const pt = screenToWorld(e.clientX, e.clientY);
      setConnectSourceId(nodeId);
      setSelectedEdgeId(null);
      setDraftThread({ fromId: nodeId, toX: pt.x, toY: pt.y });
      interactionRef.current = { type: "connect", fromId: nodeId };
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
    const inter = interactionRef.current;
    if (inter.type === "none") return;

    if (inter.type === "pan") {
      const nextVp: CanvasViewport = {
        x: inter.origX + (e.clientX - inter.startClientX),
        y: inter.origY + (e.clientY - inter.startClientY),
        zoom: viewportRef.current.zoom,
      };
      setViewport(nextVp);
      return;
    }

    if (inter.type === "drag-node") {
      const dx = (e.clientX - inter.startClientX) / viewportRef.current.zoom;
      const dy = (e.clientY - inter.startClientY) / viewportRef.current.zoom;
      if (!inter.moved && Math.hypot(dx, dy) < 2) return;
      if (!inter.historyPushed) {
        pushHistory();
        inter.historyPushed = true;
      }
      inter.moved = true;
      const nextX = Math.round(inter.origX + dx);
      const nextY = Math.round(inter.origY + dy);
      setNodes((prev) =>
        prev.map((n) => (n.id === inter.nodeId ? { ...n, x: nextX, y: nextY } : n))
      );
      return;
    }

    if (inter.type === "connect") {
      const pt = screenToWorld(e.clientX, e.clientY);
      setDraftThread({ fromId: inter.fromId, toX: pt.x, toY: pt.y });
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const inter = interactionRef.current;
    if (inter.type === "none") return;

    if (inter.type === "connect") {
      // Detect if pointer released directly over another node card
      const elUnder = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const nodeEl = elUnder?.closest("[data-canvas-node]") as HTMLElement | null;
      const targetId = nodeEl?.getAttribute("data-canvas-node");
      if (targetId && targetId !== inter.fromId) {
        createEdge(inter.fromId, targetId);
      }
      setDraftThread(null);
      setConnectSourceId(null);
    } else if (inter.type === "drag-node" && inter.moved) {
      schedulePersist(nodesRef.current, edgesRef.current, viewportRef.current);
    } else if (inter.type === "pan") {
      schedulePersist(nodesRef.current, edgesRef.current, viewportRef.current);
    }

    interactionRef.current = { type: "none" };
    if (stageRef.current?.hasPointerCapture?.(e.pointerId)) {
      stageRef.current.releasePointerCapture(e.pointerId);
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
    setViewport(nextVp);
    schedulePersist(nodesRef.current, edgesRef.current, nextVp);
    sfx.tick(delta > 0 ? 560 : 480);
  };

  const nodesById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const placedRefKeys = useMemo(
    () => new Set(nodes.filter((n) => n.refId).map((n) => `${n.kind}:${n.refId}`)),
    [nodes]
  );

  // Connected neighbor set for soft focus highlighting
  const activeNeighborIds = useMemo(() => {
    if (!selectedNodeId) return null;
    const set = new Set<string>([selectedNodeId]);
    for (const e of edges) {
      if (e.fromId === selectedNodeId) set.add(e.toId);
      if (e.toId === selectedNodeId) set.add(e.fromId);
    }
    return set;
  }, [edges, selectedNodeId]);

  const selectedEdge = selectedEdgeId
    ? edges.find((e) => e.id === selectedEdgeId) ?? null
    : null;

  const zoneFrames = useMemo(() => computeZoneFrames(nodes), [nodes]);

  if (loading) {
    return <div className="h-[68vh] min-h-[520px] rounded-3xl mirror-shimmer" />;
  }

  const dotStep = Math.max(14, Math.round(28 * viewport.zoom));

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-3 sm:inset-5 z-[85] flex flex-col rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-obsidian)] shadow-2xl overflow-hidden"
          : "space-y-4"
      }
    >
      {!fullscreen && (
        <div className="space-y-1">
          <h1 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-tight">
            Mind Canvas
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Arrange your patterns, epiphanies, skills, and small wins in one calm space - double-click to add a note, or drag from a card&apos;s edge dot to connect.
          </p>
        </div>
      )}

      {/* Infinite Canvas Viewport */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onDoubleClick={handleStageDoubleClick}
        style={{
          backgroundImage:
            "radial-gradient(circle, var(--border-strong) 1px, transparent 1px)",
          backgroundSize: `${dotStep}px ${dotStep}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        }}
        className={`relative w-full overflow-hidden touch-none select-none bg-[var(--bg-obsidian)] ${
          fullscreen
            ? "flex-1"
            : "h-[70vh] min-h-[540px] max-h-[820px] rounded-3xl border border-[var(--border-subtle)]"
        } ${connectMode ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
      >
        {/* World-Space Layer (Single GPU translate3d + scale transform) */}
        <div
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

          {/* Smooth Cubic Bezier Connection Layer */}
          <CanvasEdgesLayer
            nodesById={nodesById}
            edges={edges}
            selectedEdgeId={selectedEdgeId}
            selectedNodeId={selectedNodeId}
            draftThread={draftThread}
            onSelectEdge={(edgeId) => {
              setSelectedEdgeId(edgeId);
              setSelectedNodeId(null);
              sfx.tick(520);
            }}
          />

          {/* Memoized Node Cards */}
          {nodes.map((node) => {
            const dimmed =
              activeNeighborIds !== null && !activeNeighborIds.has(node.id);
            return (
              <CanvasNodeCard
                key={node.id}
                node={node}
                selected={selectedNodeId === node.id}
                dimmed={dimmed}
                isConnectSource={connectSourceId === node.id}
                isConnectTarget={
                  Boolean(draftThread && draftThread.fromId !== node.id) ||
                  Boolean(connectMode && connectSourceId && connectSourceId !== node.id)
                }
                connectMode={connectMode}
                onPointerDownNode={handleNodePointerDown}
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
              className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-3 py-1.5 shadow-xl backdrop-blur-md"
            >
              {EDGE_RELATION_LIST.map((rel) => {
                const meta = EDGE_RELATION_META[rel];
                const active = selectedEdge.relation === rel;
                return (
                  <button
                    key={rel}
                    type="button"
                    title={meta.description}
                    onClick={() => handleUpdateEdge(selectedEdge.id, { relation: rel })}
                    className={`rounded-full px-2.5 py-1 text-[11px] border transition cursor-pointer ${
                      active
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

        {/* Slide-In Journey Tray ("+ From Journey") */}
        <AnimatePresence>
          {trayOpen && (
            <motion.aside
              data-canvas-ui
              initial={{ x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -24, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="absolute top-14 left-3.5 bottom-20 z-30 w-72 sm:w-80 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 shadow-2xl backdrop-blur-md flex flex-col overflow-hidden"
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

              <div className="flex items-center gap-1 px-3 py-2 border-b border-[var(--border-subtle)] overflow-x-auto">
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
                  const active = trayTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTrayTab(t.id);
                        sfx.tick(500);
                      }}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] whitespace-nowrap transition cursor-pointer ${
                        active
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
                            {typeof score === "number" ? `Latest Self-Check: ${score}%` : d.label}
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
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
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
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-2 py-1.5 shadow-2xl backdrop-blur-md max-w-[95%]"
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
            <span className="w-10 text-center font-mono text-[11px] text-zinc-400 tabular-nums">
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
}
