"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  SPRING_GENTLE,
  SPRING_PILL,
  TRANSITION_BACKDROP,
  TRANSITION_MODAL,
  TRANSITION_PAGE,
} from "@/lib/motion";
import type { DistillApplySelection } from "@/components/DistillModal";
import { describeTending, TendingDots } from "@/components/TendingDots";
import { GlossaryTerm } from "@/components/TermTooltip";
import { UndoToast } from "@/components/UndoToast";
import {
  Archive,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Feather,
  Flower2,
  GripVertical,
  Layers,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

const DistillModal = dynamic(
  () => import("@/components/DistillModal").then((m) => m.DistillModal),
  { ssr: false }
);
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { DimensionIcon } from "@/components/SemanticIcons";
import {
  SOFT_SPOT_EMBLEMS,
  SoftSpotEmblem,
} from "@/components/SoftSpotEmblems";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { handleFormModEnter } from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import {
  isWebMode,
  webAddSoftSpot,
  webAddWin,
  webDeleteSoftSpot,
  webDeleteWin,
  webListSoftSpots,
  webReorderSoftSpots,
  webTouchSoftSpot,
  webUpdateSoftSpot,
} from "@/lib/webStore";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import type { DimensionId } from "@/modules/assessment/types";
import type {
  SoftSpotEmblemId,
  SoftSpotRecord,
  SoftSpotStage,
} from "@/types/mirror";

const VEIL_STORAGE_KEY = "lovemyself_soft_veil_v1";
const VIEW_MODE_KEY = "lovemyself_soft_spots_view_v3";

const STAGE_META: {
  id: SoftSpotStage;
  label: string;
  cue: string;
  pillActive: string;
  dotColor: string;
}[] = [
  {
    id: "tender",
    label: "Active",
    cue: "Still catches me off guard - worth extra care",
    pillActive: "bg-rose-500/18 text-rose-200 border-rose-400/45",
    dotColor: "bg-rose-400",
  },
  {
    id: "noticing",
    label: "Noticing",
    cue: "Catching it sooner and pausing more often",
    pillActive: "bg-amber-500/18 text-amber-200 border-amber-400/45",
    dotColor: "bg-amber-400",
  },
  {
    id: "softening",
    label: "Steadier",
    cue: "Comes up less often and passes much faster",
    pillActive: "bg-emerald-500/18 text-emerald-200 border-emerald-400/45",
    dotColor: "bg-emerald-400",
  },
];

const BODY_CUE_OPTIONS = [
  "Tight chest",
  "Knot in stomach",
  "Hot face",
  "Tense jaw",
  "Going numb",
  "Racing thoughts",
];

const OLD_REFLEX_OPTIONS = [
  "Go quiet",
  "Over-explain",
  "Snap back",
  "Check phone",
  "People-please",
  "Pull away",
];

interface StarterPebble {
  title: string;
  emblem: SoftSpotEmblemId;
  gentleAnchor: string;
  protecting: string;
  bodyCues: string[];
  oldReflexes: string[];
  dimension: DimensionId;
}

const STARTER_PEBBLES: StarterPebble[] = [
  {
    title: "Slow replies feel like pulling away",
    emblem: "raindrop",
    gentleAnchor: "Put the phone in another room for 20 minutes and tend to my own evening.",
    protecting: "This part of me just wants to feel chosen and steady.",
    bodyCues: ["Knot in stomach", "Racing thoughts"],
    oldReflexes: ["Check phone"],
    dimension: "autonomy",
  },
  {
    title: "Being corrected or critiqued feels like an attack",
    emblem: "shell",
    gentleAnchor: "Take one slow breath and ask a curious question before explaining myself.",
    protecting: "This part of me wants to feel good enough and respected.",
    bodyCues: ["Tight chest", "Hot face"],
    oldReflexes: ["Over-explain", "Snap back"],
    dimension: "non_reactive",
  },
  {
    title: "Sudden sharp tone or raised voice makes me freeze or fire back",
    emblem: "candle",
    gentleAnchor: "Lower my voice and ask for a 15-minute pause so we can talk calmly.",
    protecting: "This part of me remembers when loud voices didn't feel safe.",
    bodyCues: ["Tight chest", "Tense jaw"],
    oldReflexes: ["Snap back", "Pull away"],
    dimension: "deescalation",
  },
  {
    title: "Saying no brings a wave of guilt",
    emblem: "leaf",
    gentleAnchor: "Pause for an hour before saying yes; real friends want me rested.",
    protecting: "This part of me learned that keeping others happy kept me close.",
    bodyCues: ["Knot in stomach"],
    oldReflexes: ["People-please"],
    dimension: "autonomy",
  },
  {
    title: "Shutting down when my feelings are hurt",
    emblem: "cloud",
    gentleAnchor: "Trade silence for one plain sentence: 'That stung a little - can we talk?'",
    protecting: "This part of me worries that speaking up will push people away.",
    bodyCues: ["Tense jaw", "Going numb"],
    oldReflexes: ["Go quiet"],
    dimension: "direct_expression",
  },
  {
    title: "Lingering distance after an argument",
    emblem: "pebble",
    gentleAnchor: "Reach out with one warm line first - closeness matters more than pride.",
    protecting: "This part of me hates feeling rejected if I reach out first.",
    bodyCues: ["Tight chest", "Knot in stomach"],
    oldReflexes: ["Go quiet", "Pull away"],
    dimension: "repair",
  },
];

function formatRelativeDate(iso: string | null): string | null {
  if (!iso) return null;
  try {
    const dt = new Date(iso);
    const now = new Date();
    const sameDay =
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate();
    if (sameDay) return "Today";
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return null;
  }
}

export function SoftSpotsView() {
  const [spots, setSpots] = useState<SoftSpotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [veilOn, setVeilOn] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [mounted, setMounted] = useState(false);

  // Tactile drag-and-drop state (works across both list & grid views)
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const didReorderRef = useRef(false);
  const justDraggedRef = useRef(false);
  const spotsRef = useRef<SoftSpotRecord[]>([]);
  spotsRef.current = spots;

  // Master/Detail modal state
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);

  // Composer / Edit modal or collapsible state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [emblem, setEmblem] = useState<SoftSpotEmblemId>("pebble");
  const [stage, setStage] = useState<SoftSpotStage>("tender");
  const [gentleAnchor, setGentleAnchor] = useState("");
  const [protecting, setProtecting] = useState("");
  const [bodyCues, setBodyCues] = useState<string[]>([]);
  const [oldReflexes, setOldReflexes] = useState<string[]>([]);
  const [dimension, setDimension] = useState<DimensionId | null>(null);
  const [showDeeper, setShowDeeper] = useState(false);
  const [showStarters, setShowStarters] = useState(false);
  const [saving, setSaving] = useState(false);

  const patternDraft = useAutoDraft(
    "pattern_composer",
    {
      title,
      emblem,
      stage,
      gentleAnchor,
      protecting,
      bodyCues,
      oldReflexes,
      dimension,
    },
    {
      enabled: !editingId,
      isEmpty: (d) =>
        !d.title.trim() &&
        !d.gentleAnchor.trim() &&
        !d.protecting.trim() &&
        d.bodyCues.length === 0 &&
        d.oldReflexes.length === 0,
    }
  );

  useEffect(() => {
    const saved = readDraft<{
      title?: string;
      emblem?: SoftSpotEmblemId;
      stage?: SoftSpotStage;
      gentleAnchor?: string;
      protecting?: string;
      bodyCues?: string[];
      oldReflexes?: string[];
      dimension?: DimensionId | null;
    }>("pattern_composer");
    if (
      saved?.data &&
      (saved.data.title?.trim() ||
        saved.data.gentleAnchor?.trim() ||
        saved.data.protecting?.trim())
    ) {
      if (saved.data.title) setTitle(saved.data.title);
      if (saved.data.emblem) setEmblem(saved.data.emblem);
      if (saved.data.stage) setStage(saved.data.stage);
      if (saved.data.gentleAnchor) setGentleAnchor(saved.data.gentleAnchor);
      if (saved.data.protecting) {
        setProtecting(saved.data.protecting);
        setShowDeeper(true);
      }
      if (Array.isArray(saved.data.bodyCues) && saved.data.bodyCues.length > 0) {
        setBodyCues(saved.data.bodyCues);
        setShowDeeper(true);
      }
      if (Array.isArray(saved.data.oldReflexes) && saved.data.oldReflexes.length > 0) {
        setOldReflexes(saved.data.oldReflexes);
        setShowDeeper(true);
      }
      if (saved.data.dimension) setDimension(saved.data.dimension);
      setComposerOpen(true);
      patternDraft.markHydrated(saved.updatedAt);
    } else {
      patternDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Filter & Small Wins celebration bridge state
  const [stageFilter, setStageFilter] = useState<SoftSpotStage | "all" | "quiet">("all");
  const [distillOpen, setDistillOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [celebrateSpotId, setCelebrateSpotId] = useState<string | null>(null);
  const [savedWinSpotIds, setSavedWinSpotIds] = useState<Record<string, boolean>>({});

  // Soft 5-second Undo state for safe deletion
  const [pendingDelete, setPendingDelete] = useState<{
    spot: SoftSpotRecord;
    index: number;
  } | null>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDeleteRef = useRef<{ spot: SoftSpotRecord; index: number } | null>(null);

  const commitPendingDelete = (item: { spot: SoftSpotRecord; index: number }) => {
    if (isWebMode()) {
      webDeleteSoftSpot(item.spot.id);
      return;
    }
    void fetch(`/api/soft-spots/${item.spot.id}`, { method: "DELETE" });
  };

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      if (pendingDeleteRef.current) {
        commitPendingDelete(pendingDeleteRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setMounted(true);
    try {
      setVeilOn(window.localStorage.getItem(VEIL_STORAGE_KEY) === "1");
      const savedView = window.localStorage.getItem(VIEW_MODE_KEY);
      if (savedView === "grid" || savedView === "list") {
        setViewMode(savedView);
      }
    } catch {
      // ignore
    }

    if (isWebMode()) {
      const list = webListSoftSpots();
      setSpots(list);
      setComposerOpen((prev) => prev || list.length === 0);
      setLoading(false);
      return;
    }

    fetch("/api/soft-spots", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list: SoftSpotRecord[] = d?.softSpots || [];
        setSpots(list);
        setComposerOpen((prev) => prev || list.length === 0);
      })
      .finally(() => setLoading(false));
  }, []);

  // Close detail modal on Escape
  useEffect(() => {
    if (!selectedSpotId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedSpotId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedSpotId]);

  const toggleVeil = () => {
    const next = !veilOn;
    setVeilOn(next);
    sfx.tick(next ? 460 : 580);
    try {
      window.localStorage.setItem(VEIL_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  };

  const changeViewMode = (next: "grid" | "list") => {
    setViewMode(next);
    sfx.tick(520);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {
      // ignore
    }
  };

  const persistSpotOrder = async (orderedList: SoftSpotRecord[]) => {
    const orderedIds = orderedList.map((s) => s.id);
    if (isWebMode()) {
      webReorderSoftSpots(orderedIds);
      return;
    }
    try {
      await fetch("/api/soft-spots", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reorder", orderedIds }),
      });
    } catch {
      // optimistic UI already reflects order
    }
  };

  const moveSpotRelative = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setSpots((prev) => {
      const fromIndex = prev.findIndex((s) => s.id === fromId);
      const toIndex = prev.findIndex((s) => s.id === toId);
      if (fromIndex === -1 || toIndex === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    didReorderRef.current = true;
  };

  const handleDragStartItem = (e: React.DragEvent, id: string) => {
    setDraggingId(id);
    setDragOverId(id);
    didReorderRef.current = false;
    e.dataTransfer.effectAllowed = "move";
    try {
      e.dataTransfer.setData("text/plain", id);
    } catch {
      // ignore
    }
    sfx.tick(480);
  };

  const handleDragOverItem = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (!draggingId || draggingId === targetId) return;
    setDragOverId(targetId);
    moveSpotRelative(draggingId, targetId);
  };

  const finishDrag = () => {
    if (didReorderRef.current) {
      justDraggedRef.current = true;
      sfx.tick(600);
      void persistSpotOrder(spotsRef.current);
      setTimeout(() => {
        justDraggedRef.current = false;
      }, 140);
    }
    setDraggingId(null);
    setDragOverId(null);
    didReorderRef.current = false;
  };

  const handleKeyboardReorder = (
    e: React.KeyboardEvent,
    spotId: string,
    visibleList: SoftSpotRecord[]
  ) => {
    if (!e.altKey && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      setSelectedSpotId(spotId);
      setCelebrateSpotId(null);
      sfx.tick(540);
      return;
    }
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const idx = visibleList.findIndex((s) => s.id === spotId);
    const targetIdx = e.key === "ArrowUp" ? idx - 1 : idx + 1;
    if (idx === -1 || targetIdx < 0 || targetIdx >= visibleList.length) return;
    const targetId = visibleList[targetIdx].id;
    const current = [...spotsRef.current];
    const fromFull = current.findIndex((s) => s.id === spotId);
    const toFull = current.findIndex((s) => s.id === targetId);
    if (fromFull === -1 || toFull === -1) return;
    const [moved] = current.splice(fromFull, 1);
    current.splice(toFull, 0, moved);
    setSpots(current);
    sfx.tick(580);
    void persistSpotOrder(current);
  };

  const resetComposer = (closeAfter = false) => {
    patternDraft.clearNow();
    setEditingId(null);
    setTitle("");
    setGentleAnchor("");
    setProtecting("");
    setBodyCues([]);
    setOldReflexes([]);
    setDimension(null);
    setStage("tender");
    setShowDeeper(false);
    const idx = SOFT_SPOT_EMBLEMS.findIndex((e) => e.id === emblem);
    setEmblem(SOFT_SPOT_EMBLEMS[(idx + 1) % SOFT_SPOT_EMBLEMS.length].id);
    if (closeAfter) setComposerOpen(false);
  };

  const applyStarter = (starter: StarterPebble) => {
    setEditingId(null);
    setTitle(starter.title);
    setEmblem(starter.emblem);
    setStage("tender");
    setGentleAnchor(starter.gentleAnchor);
    setProtecting(starter.protecting);
    setBodyCues(starter.bodyCues);
    setOldReflexes(starter.oldReflexes);
    setDimension(starter.dimension);
    setShowDeeper(true);
    setComposerOpen(true);
    sfx.tick(560);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startEditing = (spot: SoftSpotRecord) => {
    setSelectedSpotId(null);
    setEditingId(spot.id);
    setTitle(spot.title);
    setEmblem(spot.emblem);
    setStage(spot.stage);
    setGentleAnchor(spot.gentleAnchor);
    setProtecting(spot.protecting);
    setBodyCues(spot.bodyCues);
    setOldReflexes(spot.oldReflexes);
    setDimension((spot.dimension as DimensionId | null) ?? null);
    setShowDeeper(
      Boolean(
        spot.protecting ||
          spot.bodyCues.length > 0 ||
          spot.oldReflexes.length > 0 ||
          spot.dimension
      )
    );
    setComposerOpen(true);
    sfx.tick(520);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleChip = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    sfx.tick(520);
    setter((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned || saving) return;

    const payload = {
      title: cleaned,
      emblem,
      stage,
      gentleAnchor: gentleAnchor.trim(),
      protecting: protecting.trim(),
      bodyCues,
      oldReflexes,
      dimension,
    };

    const currentEditingId = editingId;

    if (isWebMode()) {
      if (currentEditingId) {
        setSpots(webUpdateSoftSpot(currentEditingId, payload));
      } else {
        const { softSpots } = webAddSoftSpot(payload);
        setSpots(softSpots);
      }
      sfx.chime();
      resetComposer(true);
      return;
    }

    // Optimistically apply create or edit immediately so UI feels 0ms instant
    const snapshot = spots;
    const nowIso = new Date().toISOString();
    if (currentEditingId) {
      setSpots((prev) =>
        prev.map((s) =>
          s.id === currentEditingId
            ? { ...s, ...payload, updatedAt: nowIso }
            : s
        )
      );
    } else {
      const optimisticSpot: SoftSpotRecord = {
        id: `temp-spot-${Date.now()}`,
        ...payload,
        visitedCount: 0,
        handledCount: 0,
        lastVisitedAt: null,
        lastHandledAt: null,
        sortOrder: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setSpots((prev) => [optimisticSpot, ...prev]);
    }
    sfx.chime();
    resetComposer(true);

    setSaving(true);
    try {
      const res = currentEditingId
        ? await fetch(`/api/soft-spots/${currentEditingId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/soft-spots", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      if (res.ok) {
        const data = await res.json();
        setSpots(data.softSpots || []);
      } else {
        setSpots(snapshot);
      }
    } catch {
      setSpots(snapshot);
    } finally {
      setSaving(false);
    }
  };

  const handleStageChange = async (spot: SoftSpotRecord, nextStage: SoftSpotStage) => {
    if (spot.stage === nextStage) return;
    const rank: Record<SoftSpotStage, number> = {
      tender: 0,
      noticing: 1,
      softening: 2,
    };
    if (rank[nextStage] > rank[spot.stage]) {
      sfx.chime();
      if (nextStage === "softening") {
        setCelebrateSpotId(spot.id);
      }
    } else {
      sfx.tick(460);
    }

    if (isWebMode()) {
      setSpots(webUpdateSoftSpot(spot.id, { stage: nextStage }));
      return;
    }

    const snapshot = spots;
    const nowIso = new Date().toISOString();
    setSpots((prev) =>
      prev.map((s) =>
        s.id === spot.id ? { ...s, stage: nextStage, updatedAt: nowIso } : s
      )
    );

    try {
      const res = await fetch(`/api/soft-spots/${spot.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: nextStage }),
      });
      if (res.ok) {
        const data = await res.json();
        setSpots(data.softSpots || []);
      } else {
        setSpots(snapshot);
      }
    } catch {
      setSpots(snapshot);
    }
  };

  const handleTouch = async (spot: SoftSpotRecord, action: "visited" | "handled") => {
    if (action === "handled") {
      sfx.chime();
      setCelebrateSpotId(spot.id);
      setSavedWinSpotIds((prev) => ({ ...prev, [spot.id]: false }));
    } else {
      sfx.tick(480);
    }

    if (isWebMode()) {
      setSpots(webTouchSoftSpot(spot.id, action));
      return;
    }

    const snapshot = spots;
    const nowIso = new Date().toISOString();
    setSpots((prev) =>
      prev.map((s) =>
        s.id === spot.id
          ? {
              ...s,
              visitedCount:
                action === "visited" ? s.visitedCount + 1 : s.visitedCount,
              handledCount:
                action === "handled" ? s.handledCount + 1 : s.handledCount,
              lastVisitedAt: action === "visited" ? nowIso : s.lastVisitedAt,
              lastHandledAt: action === "handled" ? nowIso : s.lastHandledAt,
              updatedAt: nowIso,
            }
          : s
      )
    );

    try {
      const res = await fetch(`/api/soft-spots/${spot.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        const data = await res.json();
        setSpots(data.softSpots || []);
      } else {
        setSpots(snapshot);
      }
    } catch {
      setSpots(snapshot);
    }
  };

  const handleCelebrateAsWin = async (spot: SoftSpotRecord) => {
    const winTitle = `Handled "${spot.title}" calmly`;
    const winNote = spot.gentleAnchor
      ? `What helped: ${spot.gentleAnchor}`
      : "Noticed an old pattern and chose a steadier response.";

    sfx.chime();
    setSavedWinSpotIds((prev) => ({ ...prev, [spot.id]: true }));

    let createdId: string | null = null;

    if (isWebMode()) {
      const res = webAddWin({
        title: winTitle,
        note: winNote,
        sticker: "sprout",
      });
      createdId = res.win.id;
    } else {
      try {
        const res = await fetch("/api/wins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: winTitle,
            note: winNote,
            sticker: "sprout",
          }),
        });
        if (!res.ok) {
          setSavedWinSpotIds((prev) => ({ ...prev, [spot.id]: false }));
          return;
        }
        const data = (await res.json()) as { win?: { id?: string } };
        createdId = data.win?.id ?? null;
      } catch {
        setSavedWinSpotIds((prev) => ({ ...prev, [spot.id]: false }));
        return;
      }
    }

    showCalmToast({
      message: "Saved to Small Wins",
      tone: "sage",
      link: { label: "View", href: "/wins" },
      undo: createdId
        ? {
            onUndo: async () => {
              if (isWebMode()) {
                webDeleteWin(createdId!);
              } else {
                await fetch(`/api/wins/${encodeURIComponent(createdId!)}`, {
                  method: "DELETE",
                });
              }
              setSavedWinSpotIds((prev) => ({ ...prev, [spot.id]: false }));
            },
          }
        : undefined,
    });
  };

  const handleDelete = (id: string) => {
    const index = spots.findIndex((s) => s.id === id);
    if (index === -1) return;
    const target = spots[index];

    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingDeleteRef.current) {
      commitPendingDelete(pendingDeleteRef.current);
    }

    sfx.tick(340);
    if (selectedSpotId === id) setSelectedSpotId(null);
    if (editingId === id) resetComposer(true);
    setSpots((prev) => prev.filter((s) => s.id !== id));

    const nextPending = { spot: target, index };
    pendingDeleteRef.current = nextPending;
    setPendingDelete(nextPending);

    deleteTimerRef.current = setTimeout(() => {
      if (pendingDeleteRef.current?.spot.id === target.id) {
        commitPendingDelete(pendingDeleteRef.current);
        pendingDeleteRef.current = null;
        setPendingDelete(null);
      }
    }, 5000);
  };

  const handleUndoDelete = () => {
    if (!pendingDeleteRef.current) return;
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    const { spot, index } = pendingDeleteRef.current;
    pendingDeleteRef.current = null;
    setPendingDelete(null);
    sfx.chime();
    setSpots((prev) => {
      if (prev.some((s) => s.id === spot.id)) return prev;
      const copy = [...prev];
      copy.splice(Math.min(index, copy.length), 0, spot);
      return copy;
    });
  };

  const handleDismissUndo = () => {
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingDeleteRef.current) {
      commitPendingDelete(pendingDeleteRef.current);
      pendingDeleteRef.current = null;
    }
    setPendingDelete(null);
  };

  const activeSpots = useMemo(() => spots.filter((s) => !s.archived), [spots]);
  const archivedSpots = useMemo(() => spots.filter((s) => Boolean(s.archived)), [spots]);

  const quietSpotIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of activeSpots) {
      if (describeTending(s.handledCount, s.lastHandledAt, s.createdAt).isQuietLately) {
        ids.add(s.id);
      }
    }
    return ids;
  }, [activeSpots]);

  const handleRestoreArchived = async (spot: SoftSpotRecord) => {
    sfx.tick(580);
    if (isWebMode()) {
      setSpots(webUpdateSoftSpot(spot.id, { archived: false }));
      return;
    }
    const snapshot = spots;
    setSpots((prev) =>
      prev.map((s) => (s.id === spot.id ? { ...s, archived: false } : s))
    );
    try {
      const res = await fetch(`/api/soft-spots/${encodeURIComponent(spot.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: false }),
      });
      if (!res.ok) setSpots(snapshot);
    } catch {
      setSpots(snapshot);
    }
  };

  const handleApplyDistill = async ({ clusters, mode }: DistillApplySelection) => {
    const now = new Date().toISOString();
    const byId = new Map(activeSpots.map((s) => [s.id, s]));

    if (isWebMode()) {
      let nextList = spots;
      for (const c of clusters) {
        const sources = c.sourceIds.map((id) => byId.get(id)).filter((s): s is SoftSpotRecord => Boolean(s));
        const lead = sources[0];
        const mergedCues = [...new Set(sources.flatMap((s) => s.bodyCues))].slice(0, 6);
        const mergedReflexes = [...new Set(sources.flatMap((s) => s.oldReflexes))].slice(0, 6);
        const added = webAddSoftSpot({
          title: c.proposedText,
          emblem: lead?.emblem || "pebble",
          stage: lead?.stage || "noticing",
          gentleAnchor: c.proposedSecondary || lead?.gentleAnchor || "",
          protecting: lead?.protecting || "",
          bodyCues: mergedCues,
          oldReflexes: mergedReflexes,
          dimension: c.category || lead?.dimension || null,
          handledCount: c.combinedTendedCount,
          lastHandledAt: c.combinedTendedCount > 0 ? now : null,
        });
        nextList = added.softSpots;
        for (const sid of c.sourceIds) {
          nextList =
            mode === "archive"
              ? webUpdateSoftSpot(sid, { archived: true })
              : webDeleteSoftSpot(sid);
        }
      }
      setSpots(nextList);
      return;
    }

    await Promise.all(
      clusters.map(async (c) => {
        const sources = c.sourceIds
          .map((id) => byId.get(id))
          .filter((s): s is SoftSpotRecord => Boolean(s));
        const lead = sources[0];
        const mergedCues = [...new Set(sources.flatMap((s) => s.bodyCues))].slice(0, 6);
        const mergedReflexes = [...new Set(sources.flatMap((s) => s.oldReflexes))].slice(0, 6);
        await Promise.all([
          fetch("/api/soft-spots", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: c.proposedText,
              emblem: lead?.emblem || "pebble",
              stage: lead?.stage || "noticing",
              gentleAnchor: c.proposedSecondary || lead?.gentleAnchor || "",
              protecting: lead?.protecting || "",
              bodyCues: mergedCues,
              oldReflexes: mergedReflexes,
              dimension: c.category || lead?.dimension || null,
              handledCount: c.combinedTendedCount,
              lastHandledAt: c.combinedTendedCount > 0 ? now : null,
            }),
          }),
          ...c.sourceIds.map((sid) =>
            mode === "archive"
              ? fetch(`/api/soft-spots/${encodeURIComponent(sid)}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ archived: true }),
                })
              : fetch(`/api/soft-spots/${encodeURIComponent(sid)}`, {
                  method: "DELETE",
                })
          ),
        ]);
      })
    );

    const refreshed = await fetch("/api/soft-spots", { cache: "no-store" });
    if (refreshed.ok) {
      const d = await refreshed.json();
      setSpots(d.softSpots || []);
    }
  };

  const visibleSpots = useMemo(
    () =>
      stageFilter === "all"
        ? activeSpots
        : stageFilter === "quiet"
          ? activeSpots.filter((s) => quietSpotIds.has(s.id))
          : activeSpots.filter((s) => s.stage === stageFilter),
    [stageFilter, activeSpots, quietSpotIds]
  );

  const selectedSpot = useMemo(
    () =>
      selectedSpotId
        ? activeSpots.find((s) => s.id === selectedSpotId) ?? null
        : null,
    [selectedSpotId, activeSpots]
  );

  const totalHandled = useMemo(
    () => activeSpots.reduce((sum, s) => sum + s.handledCount, 0),
    [activeSpots]
  );
  const veilTextClass = veilOn
    ? "blur-[6px] group-hover/veil:blur-0 focus-within:blur-0 transition duration-200 select-none group-hover/veil:select-auto"
    : "";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-5xl mx-auto space-y-5 sm:space-y-8"
    >
      {/* 1. Calm Visual Header (ultra-compact single row on mobile; full editorial header on sm+) */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/10 border border-[var(--border-subtle)] shrink-0">
            <SoftSpotEmblem id="pebble" className="h-9 w-9" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <span className="sm:hidden text-xs text-zinc-400">
              {activeSpots.length > 0
                ? `${activeSpots.length} active · ${totalHandled} tended`
                : "Recurring loops & soft spots"}
            </span>
            <h1 className="hidden sm:block text-3xl text-zinc-50 leading-tight">
              Patterns
            </h1>
            <p className="hidden sm:block text-sm text-zinc-400">
              Recurring loops and{" "}
              <GlossaryTerm id="triggers_soft_spots">soft spots</GlossaryTerm> you&apos;re
              untangling - tap any one to open its note card.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleVeil}
            aria-label={veilOn ? "Turn off privacy blur" : "Turn on privacy blur"}
            className={`inline-flex items-center gap-2 rounded-full p-2 sm:px-3.5 sm:py-2 text-xs transition cursor-pointer ${
              veilOn
                ? "border border-amber-400/40 bg-amber-500/12 text-amber-200"
                : "border border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:border-[var(--border-strong)]"
            }`}
            title="Blur pattern titles until hovered"
          >
            {veilOn ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">
              {veilOn ? "Privacy blur on" : "Privacy blur"}
            </span>
          </button>

          {spots.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (composerOpen && !editingId) {
                  setComposerOpen(false);
                } else {
                  resetComposer(false);
                  setComposerOpen(true);
                }
                sfx.tick(540);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 sm:px-4 py-2 text-xs font-medium transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{composerOpen && !editingId ? "Close" : "Add"}</span>
              <span className="hidden sm:inline">
                {composerOpen && !editingId ? "form" : "Pattern"}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Collapsible Quick Composer */}
      <AnimatePresence initial={false}>
        {composerOpen && (
          <motion.form
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            onSubmit={handleSubmit}
            onKeyDown={handleFormModEnter}
            className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4"
          >
            {patternDraft.restoredAt && !editingId && (
              <DraftRestoredPill
                restoredAt={patternDraft.restoredAt}
                label="Pattern draft restored"
                onDiscard={() => resetComposer(false)}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 py-1.5 px-1">
                {SOFT_SPOT_EMBLEMS.map((item) => {
                  const selected = emblem === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setEmblem(item.id);
                        sfx.tick(540);
                      }}
                      title={item.label}
                      aria-label={`Choose ${item.label} emblem`}
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl transition cursor-pointer ${
                        selected
                          ? `${item.bgClass} ring-2 ring-amber-400/60 scale-105`
                          : "bg-white/[0.025] hover:bg-white/[0.06] opacity-75 hover:opacity-100"
                      }`}
                    >
                      <SoftSpotEmblem id={item.id} className="h-8 w-8" />
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs">
                {STAGE_META.map((s) => {
                  const active = stage === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setStage(s.id);
                        sfx.tick(520);
                      }}
                      title={s.cue}
                      className={`rounded-full px-3 py-1 transition cursor-pointer border ${
                        active
                          ? `${s.pillActive} font-medium`
                          : "border-transparent text-zinc-500 hover:text-zinc-200"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Name a recurring pattern or trigger (e.g., Slow replies stir up worry)..."
                maxLength={180}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)]"
              />
              <input
                type="text"
                value={gentleAnchor}
                onChange={(e) => setGentleAnchor(e.target.value)}
                placeholder="What helps next time (optional - e.g., Wait 15 min & take 3 slow breaths)..."
                maxLength={320}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] px-4 py-2.5 text-sm text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <AnimatePresence initial={false}>
              {showDeeper && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden -mx-1 px-1 pb-1"
                >
                  <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                    <div className="space-y-2">
                      <div className="text-xs text-zinc-500">How it shows up in my body</div>
                      <div className="flex flex-wrap gap-1.5">
                        {BODY_CUE_OPTIONS.map((cue) => {
                          const active = bodyCues.includes(cue);
                          return (
                            <button
                              key={cue}
                              type="button"
                              onClick={() => toggleChip(cue, setBodyCues)}
                              className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                                active
                                  ? "bg-amber-500/20 text-amber-200 border border-amber-400/45"
                                  : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-transparent"
                              }`}
                            >
                              {cue}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs text-zinc-500">My old protective reflex</div>
                      <div className="flex flex-wrap gap-1.5">
                        {OLD_REFLEX_OPTIONS.map((reflex) => {
                          const active = oldReflexes.includes(reflex);
                          return (
                            <button
                              key={reflex}
                              type="button"
                              onClick={() => toggleChip(reflex, setOldReflexes)}
                              className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                                active
                                  ? "bg-rose-500/18 text-rose-200 border border-rose-400/45"
                                  : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-transparent"
                              }`}
                            >
                              {reflex}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs text-zinc-500">
                        What this part of me is trying to protect (optional)
                      </div>
                      <input
                        type="text"
                        value={protecting}
                        onChange={(e) => setProtecting(e.target.value)}
                        placeholder="e.g., This part of me just wants to feel safe, heard, and chosen..."
                        maxLength={320}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-white/[0.015] px-3.5 py-2 text-sm text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)]"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs text-zinc-500">
                        Link to a Practice skill (optional)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ASSESSMENT_DIMENSIONS.map((dim) => {
                          const active = dimension === dim.id;
                          return (
                            <button
                              key={dim.id}
                              type="button"
                              onClick={() => {
                                setDimension(active ? null : dim.id);
                                sfx.tick(540);
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                                active
                                  ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/45"
                                  : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-transparent"
                              }`}
                            >
                              <DimensionIcon dimension={dim.id} className="h-3 w-3" />
                              {dim.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowDeeper((v) => !v);
                    sfx.tick(500);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                >
                  {showDeeper ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  {showDeeper ? "Hide deeper details" : "Explore a little deeper"}
                </button>

                {spots.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowStarters((v) => !v);
                      sfx.tick(500);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    {showStarters ? "Hide starter ideas" : "Starter ideas"}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {(editingId || spots.length > 0) && (
                  <button
                    type="button"
                    onClick={() => resetComposer(true)}
                    className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!title.trim() || saving}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {editingId ? "Save changes" : "Save Pattern"}
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* 3. Loading Skeleton OR Starter Pebbles */}
      {loading ? (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 rounded-2xl mirror-shimmer" />
          ))}
        </section>
      ) : spots.length === 0 || showStarters ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-zinc-400">
              {spots.length === 0
                ? "Not sure where to start? Tap a common pattern to personalize it:"
                : "Tap any starter to pre-fill and make it your own:"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {STARTER_PEBBLES.map((starter) => (
              <button
                key={starter.title}
                type="button"
                onClick={() => applyStarter(starter)}
                className="group mirror-card rounded-2xl p-4 text-left hover:border-[var(--border-strong)] transition cursor-pointer space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <SoftSpotEmblem id={starter.emblem} className="h-6 w-6 shrink-0" />
                  <span className="font-serif-soft text-sm text-zinc-100 group-hover:text-zinc-50 leading-snug">
                    {starter.title}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 leading-relaxed line-clamp-2">
                  {starter.gentleAnchor}
                </p>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* 4. Master View: Compact Titles Only + Filter Pills + Grid/List Toggle */}
      {activeSpots.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap py-0.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setStageFilter("all");
                  sfx.tick(500);
                }}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                  stageFilter === "all"
                    ? "bg-zinc-100 text-zinc-950 font-medium"
                    : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                All ({activeSpots.length})
              </button>
              {quietSpotIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setStageFilter(stageFilter === "quiet" ? "all" : "quiet");
                    sfx.tick(510);
                  }}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                    stageFilter === "quiet"
                      ? "border border-amber-300/45 bg-amber-500/18 text-amber-100 font-medium"
                      : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                  }`}
                  title="Patterns you haven't tended yet or haven't revisited in 14+ days"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300/75" />
                  Quiet lately
                </button>
              )}
              {STAGE_META.map((s) => {
                const count = activeSpots.filter((sp) => sp.stage === s.id).length;
                const active = stageFilter === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setStageFilter(s.id);
                      sfx.tick(520);
                    }}
                    className={`${
                      count === 0 && !active ? "hidden sm:inline-flex" : "inline-flex"
                    } shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                      active
                        ? "bg-zinc-100 text-zinc-950 font-medium"
                        : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <PatternStatusGlyph
                      stage={s.id}
                      className="h-4 w-4"
                      showTooltip={false}
                    />
                    <span>
                      {s.label} ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {activeSpots.length >= 3 && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(540);
                    setDistillOpen(true);
                  }}
                  title="Gently weave overlapping patterns into a shorter list"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] hover:border-[var(--border-strong)] p-2 sm:px-3 sm:py-1.5 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer shrink-0"
                >
                  <Layers className="h-3.5 w-3.5 text-emerald-300/85" />
                  <span className="hidden sm:inline">Distill</span>
                </button>
              )}

              {/* Card / List View Toggle (available on both mobile and desktop) */}
              <div
                role="group"
                aria-label="Patterns layout"
                className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => changeViewMode("grid")}
                  aria-label="Card view"
                  aria-pressed={viewMode === "grid"}
                  title="Card view"
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 sm:px-2.5 sm:py-1 text-xs transition cursor-pointer ${
                    viewMode === "grid"
                      ? "border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium shadow-xs"
                      : "border border-transparent text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => changeViewMode("list")}
                  aria-label="List view"
                  aria-pressed={viewMode === "list"}
                  title="List view"
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 sm:px-2.5 sm:py-1 text-xs transition cursor-pointer ${
                    viewMode === "list"
                      ? "border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium shadow-xs"
                      : "border border-transparent text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">List</span>
                </button>
              </div>
            </div>
          </div>

          {/* Master Card Grid (default) OR Compact List with Smooth Drag-and-Drop */}
          {viewMode === "grid" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-3.5">
              {visibleSpots.map((spot) => {
                const emblemMeta =
                  SOFT_SPOT_EMBLEMS.find((e) => e.id === spot.emblem) ??
                  SOFT_SPOT_EMBLEMS[0];
                const isDragging = draggingId === spot.id;
                const isDropTarget = dragOverId === spot.id && draggingId && draggingId !== spot.id;
                const anchorText = spot.gentleAnchor?.trim() || "";
                const protectingText = !anchorText ? spot.protecting?.trim() || "" : "";

                return (
                  <motion.div
                    key={spot.id}
                    layout
                    transition={SPRING_GENTLE}
                    draggable
                    onDragStart={(e) =>
                      handleDragStartItem(e as unknown as React.DragEvent, spot.id)
                    }
                    onDragOver={(e) =>
                      handleDragOverItem(e as unknown as React.DragEvent, spot.id)
                    }
                    onDrop={(e) => {
                      e.preventDefault();
                      finishDrag();
                    }}
                    onDragEnd={finishDrag}
                    onKeyDown={(e) => handleKeyboardReorder(e, spot.id, visibleSpots)}
                    onClick={() => {
                      if (justDraggedRef.current) return;
                      setSelectedSpotId(spot.id);
                      setCelebrateSpotId(null);
                      sfx.tick(540);
                    }}
                    role="button"
                    tabIndex={0}
                    className={`group group/veil mirror-card rounded-2xl p-4 sm:p-5 text-left transition flex flex-col justify-between gap-3.5 select-none ${
                      isDragging
                        ? "opacity-55 scale-[0.985] border-emerald-400/45 cursor-grabbing"
                        : isDropTarget
                          ? "border-emerald-400/40 bg-emerald-500/[0.04] cursor-grab"
                          : "hover:border-[var(--border-strong)] cursor-pointer"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl shrink-0 mt-0.5 ${emblemMeta.bgClass}`}
                          >
                            <SoftSpotEmblem id={spot.emblem} className="h-6 w-6 sm:h-7 sm:w-7" />
                          </div>
                          <h2
                            className={`font-serif-soft text-[1.04rem] sm:text-base text-zinc-100 group-hover:text-zinc-50 leading-snug ${veilTextClass}`}
                          >
                            {spot.title}
                          </h2>
                        </div>
                        <GripVertical
                          aria-hidden
                          className={`hidden sm:block h-3.5 w-3.5 transition-all duration-200 shrink-0 -mr-1 mt-1 cursor-grab ${
                            isDragging
                              ? "opacity-95 text-emerald-300"
                              : "opacity-15 text-zinc-500 group-hover:opacity-75 group-hover:text-zinc-300"
                          }`}
                        />
                      </div>

                      {anchorText && (
                        <p
                          className={`border-l-2 border-emerald-400/35 pl-3 text-xs sm:text-[13px] text-zinc-300/90 leading-relaxed ${veilTextClass}`}
                        >
                          {anchorText}
                        </p>
                      )}

                      {protectingText && (
                        <p
                          className={`text-xs text-zinc-400 leading-relaxed line-clamp-2 ${veilTextClass}`}
                        >
                          {protectingText}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/70">
                      <div className="flex items-center gap-2">
                        <PatternStatusGlyph stage={spot.stage} className="h-5 w-5 sm:h-6 sm:w-6" />
                        <TendingDots
                          count={spot.handledCount}
                          lastTendedAt={spot.lastHandledAt}
                          createdAt={spot.createdAt}
                          onTend={() => void handleTouch(spot, "handled")}
                          tendLabel="Handled calmly"
                          compact
                        />
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs text-zinc-500 group-hover:text-zinc-200 transition">
                        Open
                        <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="mirror-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
              {visibleSpots.map((spot) => {
                const emblemMeta =
                  SOFT_SPOT_EMBLEMS.find((e) => e.id === spot.emblem) ??
                  SOFT_SPOT_EMBLEMS[0];
                const isDragging = draggingId === spot.id;
                const isDropTarget = dragOverId === spot.id && draggingId && draggingId !== spot.id;

                return (
                  <motion.div
                    key={spot.id}
                    layout
                    transition={SPRING_PILL}
                    draggable
                    onDragStart={(e) =>
                      handleDragStartItem(e as unknown as React.DragEvent, spot.id)
                    }
                    onDragOver={(e) =>
                      handleDragOverItem(e as unknown as React.DragEvent, spot.id)
                    }
                    onDrop={(e) => {
                      e.preventDefault();
                      finishDrag();
                    }}
                    onDragEnd={finishDrag}
                    onKeyDown={(e) => handleKeyboardReorder(e, spot.id, visibleSpots)}
                    onClick={() => {
                      if (justDraggedRef.current) return;
                      setSelectedSpotId(spot.id);
                      setCelebrateSpotId(null);
                      sfx.tick(540);
                    }}
                    role="button"
                    tabIndex={0}
                    className={`group group/veil w-full px-3.5 sm:pl-2.5 sm:pr-5 py-3.5 text-left transition flex items-center justify-between gap-3 sm:gap-4 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)] ${
                      isDragging
                        ? "opacity-50 bg-white/[0.05] cursor-grabbing"
                        : isDropTarget
                          ? "bg-emerald-500/[0.05] cursor-grab"
                          : "hover:bg-white/[0.03] cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GripVertical
                        aria-hidden
                        className={`hidden sm:block h-3.5 w-3.5 transition-all duration-200 shrink-0 cursor-grab ${
                          isDragging
                            ? "opacity-95 text-emerald-300"
                            : "opacity-15 text-zinc-500 group-hover:opacity-75 group-hover:text-zinc-300"
                        }`}
                      />
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${emblemMeta.bgClass}`}
                      >
                        <SoftSpotEmblem id={spot.emblem} className="h-6 w-6" />
                      </div>
                      <span
                        className={`font-serif-soft text-base text-zinc-100 group-hover:text-zinc-50 line-clamp-2 sm:truncate pl-0.5 ${veilTextClass}`}
                      >
                        {spot.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                      <div className="hidden sm:flex items-center">
                        <TendingDots
                          count={spot.handledCount}
                          lastTendedAt={spot.lastHandledAt}
                          createdAt={spot.createdAt}
                          onTend={() => void handleTouch(spot, "handled")}
                          tendLabel="Handled calmly"
                          compact
                        />
                      </div>
                      <PatternStatusGlyph stage={spot.stage} className="h-6 w-6" />
                      <ChevronRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition" />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Quiet collapsible drawer for distilled/archived original patterns */}
          {archivedSpots.length > 0 && (
            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
              <button
                type="button"
                onClick={() => {
                  sfx.tick(480);
                  setShowArchived((v) => !v);
                }}
                className="flex items-center gap-2 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>Distilled originals ({archivedSpots.length})</span>
                {showArchived ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {showArchived && (
                <div className="space-y-2">
                  {archivedSpots.map((orig) => (
                    <div
                      key={orig.id}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <SoftSpotEmblem id={orig.emblem} className="h-6 w-6 shrink-0" />
                        <span className="font-serif-soft text-sm text-zinc-300 line-clamp-2 sm:truncate">
                          {orig.title}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRestoreArchived(orig)}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1 text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer shrink-0"
                      >
                        <RotateCcw className="h-3 w-3" /> Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 5. Master/Detail Care Modal (Portaled to document.body above all stacking contexts) */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {selectedSpot && (() => {
              const spot = selectedSpot;
              const emblemMeta =
                SOFT_SPOT_EMBLEMS.find((e) => e.id === spot.emblem) ??
                SOFT_SPOT_EMBLEMS[0];
              const stageMeta =
                STAGE_META.find((s) => s.id === spot.stage) ?? STAGE_META[0];
              const dimMeta = spot.dimension
                ? ASSESSMENT_DIMENSIONS.find((d) => d.id === spot.dimension)
                : null;
              const lastHandled = formatRelativeDate(spot.lastHandledAt);
              const lastVisited = formatRelativeDate(spot.lastVisitedAt);
              const showCelebrate = celebrateSpotId === spot.id;
              const winSaved = Boolean(savedWinSpotIds[spot.id]);

              return (
                <motion.div
                  key="soft-spot-modal-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={TRANSITION_BACKDROP}
                  onClick={() => setSelectedSpotId(null)}
                  className="fixed inset-0 z-[95] flex items-start justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto overscroll-contain"
                >
                  <motion.div
                    key={spot.id}
                    initial={{ opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    transition={TRANSITION_MODAL}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-7 shadow-2xl space-y-5 my-auto"
                  >
                    {/* Modal Header */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`flex h-12 w-12 items-center justify-center rounded-2xl shrink-0 ${emblemMeta.bgClass}`}
                        >
                          <SoftSpotEmblem id={spot.emblem} className="h-9 w-9" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <h2 className="font-serif-soft text-xl text-zinc-50 leading-snug">
                            {spot.title}
                          </h2>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
                            {lastHandled && (
                              <span className="text-emerald-400/90">
                                Handled calmly · {lastHandled}
                              </span>
                            )}
                            {lastHandled && lastVisited && <span>·</span>}
                            {lastVisited && <span>Came up · {lastVisited}</span>}
                            {!lastHandled && !lastVisited && (
                              <span>
                                Added {formatRelativeDate(spot.createdAt) ?? "recently"}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSpotId(null);
                          sfx.tick(440);
                        }}
                        aria-label="Close detail"
                        className="rounded-full p-2 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Healing Stage Switcher */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {STAGE_META.map((s) => {
                          const active = spot.stage === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => handleStageChange(spot, s.id)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs border transition cursor-pointer ${
                                active
                                  ? `${s.pillActive} font-medium`
                                  : "border-transparent bg-white/[0.03] text-zinc-400 hover:text-zinc-200"
                              }`}
                            >
                              <PatternStatusGlyph
                                stage={s.id}
                                className="h-4 w-4"
                                showTooltip={false}
                              />
                              <span>{s.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-xs text-zinc-500">{stageMeta.cue}</p>
                    </div>

                    {/* What helps next time */}
                    {spot.gentleAnchor && (
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] px-4 py-3.5 space-y-1">
                        <div className="text-[11px] uppercase tracking-[0.12em] text-emerald-400/90 font-medium">
                          What helps next time
                        </div>
                        <p className="text-sm text-zinc-100 leading-relaxed">
                          {spot.gentleAnchor}
                        </p>
                      </div>
                    )}

                    {/* Compassionate Reframe + Body & Reflex Cues */}
                    {(spot.protecting ||
                      spot.bodyCues.length > 0 ||
                      spot.oldReflexes.length > 0) && (
                      <div className="space-y-3">
                        {spot.protecting && (
                          <p className="text-sm text-zinc-300 italic leading-relaxed border-l-2 border-amber-400/40 pl-3.5">
                            {spot.protecting}
                          </p>
                        )}
                        {(spot.bodyCues.length > 0 || spot.oldReflexes.length > 0) && (
                          <div className="flex flex-wrap gap-1.5">
                            {spot.bodyCues.map((c) => (
                              <span
                                key={`mb-${c}`}
                                className="rounded-full bg-amber-500/12 text-amber-300/95 px-3 py-1 text-xs"
                              >
                                {c}
                              </span>
                            ))}
                            {spot.oldReflexes.map((r) => (
                              <span
                                key={`mr-${r}`}
                                className="rounded-full bg-white/[0.04] text-zinc-300 px-3 py-1 text-xs"
                              >
                                {r}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Small Wins Celebration Bridge */}
                    <AnimatePresence>
                      {showCelebrate && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          {winSaved ? (
                            <>
                              <span className="inline-flex items-center gap-1.5 text-emerald-200">
                                <Check className="h-4 w-4" /> Saved to Small Wins
                              </span>
                              <Link
                                href="/wins"
                                onClick={() => setSelectedSpotId(null)}
                                className="text-emerald-300 hover:text-emerald-200 font-medium inline-flex items-center gap-1"
                              >
                                View <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </>
                          ) : (
                            <>
                              <span className="text-emerald-200">
                                You handled this calmly - save to Small Wins?
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCelebrateAsWin(spot)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 text-emerald-100 px-3.5 py-1 font-medium transition cursor-pointer"
                              >
                                <Flower2 className="h-3.5 w-3.5" /> Save win
                              </button>
                            </>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Primary Care Actions */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleTouch(spot, "visited")}
                        className="rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-4 py-2 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
                      >
                        Came up today
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTouch(spot, "handled")}
                        className="rounded-full border border-emerald-400/35 bg-emerald-500/12 hover:bg-emerald-500/20 px-4 py-2 text-xs text-emerald-200 font-medium transition cursor-pointer"
                      >
                        Handled calmly
                      </button>
                    </div>

                    {/* Modal Footer: Practice link + Edit + Delete */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                      <div>
                        {dimMeta && (
                          <Link
                            href={`/practice?dimension=${dimMeta.id}`}
                            onClick={() => {
                              setSelectedSpotId(null);
                              sfx.tick(560);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs text-emerald-300 hover:text-emerald-200 font-medium transition"
                          >
                            Practice {dimMeta.shortLabel}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditing(spot)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(spot.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 px-3.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              );
            })()}
          </AnimatePresence>,
          document.body
        )}
      <DistillModal
        open={distillOpen}
        kind="patterns"
        items={activeSpots.map((s) => ({
          id: s.id,
          text: s.title,
          secondary: s.gentleAnchor,
          category: s.dimension || undefined,
          tendedCount: s.handledCount,
        }))}
        quietIds={quietSpotIds}
        onClose={() => setDistillOpen(false)}
        onApply={handleApplyDistill}
      />

      <UndoToast
        open={Boolean(pendingDelete)}
        message={
          pendingDelete ? `Removed "${pendingDelete.spot.title}"` : ""
        }
        onUndo={handleUndoDelete}
        onDismiss={handleDismissUndo}
      />
    </motion.div>
  );
}
