"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  EASE_SILK,
  TRANSITION_BACKDROP,
  TRANSITION_CARD,
  TRANSITION_MODAL,
  TRANSITION_PAGE,
} from "@/lib/motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Feather,
  Heart,
  Keyboard,
  Layers,
  MessageCircle,
  MessageCircleHeart,
  Pointer,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Sun,
  Trash2,
  Users,
  Wind,
  X,
} from "lucide-react";
import { SpeakButton } from "@/components/SpeakButton";
import { RotatingCalmText } from "@/components/RotatingCalmText";
import { audioSanctuary } from "@/lib/audioController";
import {
  handleActionModEnter,
  useSubmitShortcutLabel,
} from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import {
  isWebMode,
  webListPractice,
  webSavePractice,
  webSetPracticeFeeling,
} from "@/lib/webStore";
import {
  getWorkspacePrefs,
  subscribeWorkspacePrefs,
} from "@/lib/workspacePrefs";
import { DimensionIcon } from "@/components/SemanticIcons";
import { TermTooltip } from "@/components/TermTooltip";
const ScenarioVignette = dynamic(
  () => import("./ScenarioVignette").then((m) => m.ScenarioVignette),
  {
    ssr: false,
    loading: () => <div className="h-12 w-12 rounded-2xl bg-white/[0.02]" />,
  }
);

const ScenarioTypingComposer = dynamic(
  () =>
    import("./ScenarioTypingComposer").then((m) => m.ScenarioTypingComposer),
  {
    ssr: false,
    loading: () => (
      <div className="h-28 w-full rounded-2xl mirror-shimmer" />
    ),
  }
);
import { DIMENSION_TOOLTIPS } from "@/modules/assessment/frameworks";
import { loadAssessmentAttempts } from "@/modules/assessment/storage";
import { evaluateAssessment } from "@/modules/assessment/scoring";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import type { DimensionId } from "@/modules/assessment/types";
import type { SoftSpotRecord } from "@/types/mirror";
import { FEATURED_SCENARIOS } from "../scenarios";
import {
  EXTRA_SCENARIO_CATALOG,
  loadExtraScenarioById,
  prefetchExtraScenarioChunk,
  type ExtraScenarioMeta,
} from "../scenarioCatalog";
import { TEXT_THREAD_SCENARIOS } from "../threadAdapter";
import { getScenarioStepCount } from "../scenarioUtils";
import type {
  PracticeFeeling,
  PracticeSessionRecord,
  ScenarioChain,
  ScenarioChoice,
} from "../types";

type InteractionMode = "tap" | "type";
type FormatFilter = "all" | "text" | "scene";

const INPUT_MODE_KEY = "lovemyself_scenario_input_mode_v1";

interface CatalogEntry {
  id: string;
  title: string;
  dimension: DimensionId;
  dimensionLabel: string;
  durationLabel: string;
  hook: string;
  format: "text" | "scene";
  proactive?: boolean;
  featured?: boolean;
  chain?: ScenarioChain;
  extraMeta?: ExtraScenarioMeta;
}

const POST_PRACTICE_FEELINGS: {
  id: PracticeFeeling;
  label: string;
  note: string;
  icon: typeof Feather;
  activeRing: string;
  iconTone: string;
}[] = [
  {
    id: "steadier",
    label: "Steadier",
    note: "That calm muscle gets stronger every time you rehearse it.",
    icon: Feather,
    activeRing: "border-emerald-400/60 bg-emerald-500/14 text-emerald-100",
    iconTone: "text-emerald-400",
  },
  {
    id: "clearer",
    label: "Clearer",
    note: "Seeing what lands makes real-life conversations feel much lighter.",
    icon: Sun,
    activeRing: "border-amber-400/55 bg-amber-500/14 text-amber-100",
    iconTone: "text-amber-400",
  },
  {
    id: "challenging",
    label: "Challenging",
    note: "The tricky moments are where the deepest growth lives.",
    icon: Wind,
    activeRing: "border-cyan-400/55 bg-cyan-500/14 text-cyan-100",
    iconTone: "text-cyan-400",
  },
  {
    id: "tender",
    label: "Tender",
    note: "Be gentle with yourself - showing up to practice counts.",
    icon: Heart,
    activeRing: "border-rose-400/55 bg-rose-500/14 text-rose-100",
    iconTone: "text-rose-400",
  },
];

/** Top 1-per-skill text thread picks so Featured stays balanced across skills */
const FEATURED_TEXT_IDS = new Set([
  "dry-text-shift",
  "asking-for-help-text",
  "forgot-birthday-dinner",
  "parent-guilt-visit",
  "argument-spiraling-text",
  "after-snappy-friend-text",
]);

/** Curated mixed Featured set (3 text threads + 3 in-person scenes, 1 per skill) */
const MIXED_FEATURED_TEXT_DIMS = new Set<DimensionId>([
  "non_reactive",
  "ownership",
  "repair",
]);

const CUSTOM_SCENARIO_LOADING_PHRASES = [
  "Setting the scene...",
  "Shaping your 3-turn conversation...",
  "Finding grounded words...",
  "Balancing each turn...",
  "Almost ready to rehearse...",
] as const;

export function PracticeStudio() {
  const submitShortcut = useSubmitShortcutLabel();

  const [interactionMode, setInteractionMode] = useState<InteractionMode>("tap");
  const [formatFilter, setFormatFilter] = useState<FormatFilter>("all");
  const [dimensionFilter, setDimensionFilter] = useState<DimensionId | "all">("all");
  const [expandedMobileGroups, setExpandedMobileGroups] = useState<Record<string, boolean>>({});
  const [showScores, setShowScores] = useState(false);

  const [sessions, setSessions] = useState<PracticeSessionRecord[]>([]);
  const [recommendedDims, setRecommendedDims] = useState<DimensionId[]>([
    "non_reactive",
    "repair",
  ]);
  const [activeScenario, setActiveScenario] = useState<ScenarioChain | null>(null);
  const [currentNodeId, setCurrentNodeId] = useState<string>("t1");
  const [pickedChoice, setPickedChoice] = useState<ScenarioChoice | null>(null);
  const [stepHistory, setStepHistory] = useState<
    {
      step: number;
      speakerLine: string;
      choice: ScenarioChoice;
      typedStats?: { wpm: number; accuracy: number };
    }[]
  >([]);
  const [completed, setCompleted] = useState(false);
  const [showTurnRecap, setShowTurnRecap] = useState(false);
  const [lastSessionId, setLastSessionId] = useState<string | null>(null);
  const [postFeeling, setPostFeeling] = useState<PracticeFeeling | null>(null);

  // Optional local Ollama custom scenario builder & saved custom scenarios
  const [customScenarios, setCustomScenarios] = useState<ScenarioChain[]>([]);
  const [softSpots, setSoftSpots] = useState<SoftSpotRecord[]>([]);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customSituation, setCustomSituation] = useState("");
  const [customDim, setCustomDim] = useState<DimensionId>("non_reactive");
  const [selectedSoftSpot, setSelectedSoftSpot] = useState<SoftSpotRecord | null>(
    null
  );
  const [showAllModalPatterns, setShowAllModalPatterns] = useState(false);
  const [modalPatternQuery, setModalPatternQuery] = useState("");
  const [previousCustomDraft, setPreviousCustomDraft] = useState<string | null>(
    null
  );
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const reactionCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!customModalOpen) {
      setShowAllModalPatterns(false);
      setModalPatternQuery("");
      setPreviousCustomDraft(null);
    }
  }, [customModalOpen]);

  const setPersistedInteractionMode = useCallback((next: InteractionMode) => {
    setInteractionMode(next);
    sfx.tick(next === "type" ? 560 : 520);
    if (next === "type") sfx.warmUp();
    try {
      window.localStorage.setItem(INPUT_MODE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  // Unified catalog of all 52 built-in scenarios (18 Text Threads + 6 Featured Scenes + 20 Extra Scenes + 8 Proactive)
  const unifiedCatalog = useMemo<CatalogEntry[]>(() => {
    const textEntries: CatalogEntry[] = TEXT_THREAD_SCENARIOS.map((s) => ({
      id: s.id,
      title: s.title,
      dimension: s.dimension,
      dimensionLabel: s.dimensionLabel,
      durationLabel: s.durationLabel,
      hook: s.hook,
      format: "text",
      proactive: s.proactive,
      featured: s.featured,
      chain: s,
    }));
    const featuredSceneEntries: CatalogEntry[] = FEATURED_SCENARIOS.map((s) => ({
      id: s.id,
      title: s.title,
      dimension: s.dimension,
      dimensionLabel: s.dimensionLabel,
      durationLabel: s.durationLabel,
      hook: s.hook,
      format: "scene",
      proactive: s.proactive,
      featured: s.featured,
      chain: { ...s, format: "scene" },
    }));
    const extraSceneEntries: CatalogEntry[] = EXTRA_SCENARIO_CATALOG.map((m) => ({
      id: m.id,
      title: m.title,
      dimension: m.dimension,
      dimensionLabel: m.dimensionLabel,
      durationLabel: m.durationLabel,
      hook: m.hook,
      format: m.format ?? "scene",
      proactive: m.proactive,
      featured: m.featured,
      extraMeta: m,
    }));
    return [...textEntries, ...featuredSceneEntries, ...extraSceneEntries];
  }, []);

  const exitActiveScenario = useCallback(() => {
    setActiveScenario(null);
    sfx.tick(380);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has("start")) {
          url.searchParams.delete("start");
          window.history.replaceState(
            null,
            "",
            url.pathname + (url.search ? url.search : "")
          );
        }
      } catch {
        // ignore
      }
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, []);

  const startScenario = useCallback((scenario: ScenarioChain) => {
    setActiveScenario(scenario);
    setCurrentNodeId(scenario.nodes[0].id);
    setPickedChoice(null);
    setStepHistory([]);
    setCompleted(false);
    setShowTurnRecap(false);
    setLastSessionId(null);
    setPostFeeling(null);
    setGenError(null);
    sfx.tick(560);
  }, []);

  const startCatalogEntry = useCallback(
    async (entry: CatalogEntry) => {
      if (entry.chain) {
        startScenario(entry.chain);
        return;
      }
      if (entry.extraMeta) {
        const loaded = await loadExtraScenarioById(
          entry.extraMeta.id,
          entry.extraMeta.chunk
        );
        if (loaded) startScenario({ ...loaded, format: loaded.format ?? entry.format });
      }
    },
    [startScenario]
  );

  useEffect(() => {
    let active = true;
    setMounted(true);
    setShowScores(getWorkspacePrefs().showScores);
    const unsubPrefs = subscribeWorkspacePrefs((p) =>
      setShowScores(p.showScores)
    );

    try {
      const savedMode = window.localStorage.getItem(INPUT_MODE_KEY);
      if (savedMode === "tap" || savedMode === "type") {
        setInteractionMode(savedMode);
      }

      const params = new URLSearchParams(window.location.search);
      const dim = params.get("dimension") as DimensionId | null;
      if (dim && ASSESSMENT_DIMENSIONS.some((d) => d.id === dim)) {
        setDimensionFilter(dim);
      }
      const modeParam = params.get("mode");
      if (modeParam === "tap" || modeParam === "type") {
        setInteractionMode(modeParam);
      }
      const startId = params.get("start");
      if (startId) {
        const directMatch =
          TEXT_THREAD_SCENARIOS.find((s) => s.id === startId) ??
          FEATURED_SCENARIOS.find((s) => s.id === startId);
        if (directMatch) {
          startScenario(directMatch);
        }
      }
    } catch {
      // ignore
    }

    const loadPracticeData = async () => {
      try {
        const practiceTask = isWebMode()
          ? Promise.resolve({
              sessions: webListPractice(),
              customScenarios: [] as ScenarioChain[],
            })
          : fetch("/api/practice")
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null);

        const softSpotsTask = isWebMode()
          ? Promise.resolve(null)
          : fetch("/api/soft-spots")
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null);

        const assessmentsTask = loadAssessmentAttempts().catch(() => []);

        const [pData, sData, attempts] = await Promise.all([
          practiceTask,
          softSpotsTask,
          assessmentsTask,
        ]);

        if (!active) return;
        if (pData?.sessions) setSessions(pData.sessions);
        if (pData?.customScenarios) setCustomScenarios(pData.customScenarios);
        if (sData?.softSpots) setSoftSpots(sData.softSpots);

        if (attempts.length > 0) {
          const ev = evaluateAssessment(attempts[0].answers);
          const firstDim = ev.lowestDimensions[0].dimension;
          setRecommendedDims([firstDim, ev.lowestDimensions[1].dimension]);
          setCustomDim(firstDim);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadPracticeData();
    return () => {
      active = false;
      unsubPrefs();
    };
  }, [startScenario]);

  useEffect(() => {
    if (!customModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !generating) setCustomModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [customModalOpen, generating]);

  // Auto-speak spoken line only when audio sanctuary voice is explicitly enabled
  useEffect(() => {
    if (!activeScenario || completed) {
      audioSanctuary.stopSpeaking();
      return;
    }
    const node = activeScenario.nodes.find((n) => n.id === currentNodeId);
    if (node) {
      const cleanLine = node.speakerLine.replace(/^["(]|[")]$/g, "").trim();
      if (cleanLine) {
        audioSanctuary.speak(cleanLine, { delayMs: 780 });
      }
    }
    return () => {
      audioSanctuary.stopSpeaking();
    };
  }, [activeScenario, currentNodeId, completed]);

  const startRandomScenario = async () => {
    const filteredPool: (CatalogEntry | ScenarioChain)[] = [
      ...unifiedCatalog.filter(
        (item) =>
          (formatFilter === "all" || item.format === formatFilter) &&
          (dimensionFilter === "all" || item.dimension === dimensionFilter)
      ),
      ...customScenarios.filter(
        (c) =>
          (formatFilter === "all" || formatFilter === "scene") &&
          (dimensionFilter === "all" || c.dimension === dimensionFilter)
      ),
    ];

    const fallbackPool = filteredPool.length > 0 ? filteredPool : unifiedCatalog;
    const excludeId = activeScenario?.id ?? sessions[0]?.scenarioId;
    const pool = fallbackPool.filter((s) => s.id !== excludeId);
    const source = pool.length > 0 ? pool : fallbackPool;
    const picked = source[Math.floor(Math.random() * source.length)];

    if ("nodes" in picked) {
      startScenario(picked);
    } else {
      await startCatalogEntry(picked);
    }
  };

  const handleChoose = useCallback(
    (choice: ScenarioChoice, typedStats?: { wpm: number; accuracy: number }) => {
      if (pickedChoice) return;
      setPickedChoice(choice);
      if (typedStats) {
        // Attach typed stats temporarily onto stepHistory when advancing via ref
        pendingTypedStatsRef.current = typedStats;
      } else {
        pendingTypedStatsRef.current = undefined;
        sfx.tick(
          choice.quality === "grounded"
            ? 640
            : choice.quality === "mixed"
              ? 500
              : 380
        );
      }
      setTimeout(() => {
        reactionCardRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 120);
    },
    [pickedChoice]
  );

  const pendingTypedStatsRef = useRef<
    { wpm: number; accuracy: number } | undefined
  >(undefined);

  const handleAdvance = useCallback(async () => {
    if (!activeScenario || !pickedChoice) return;
    const node = activeScenario.nodes.find((n) => n.id === currentNodeId);
    const nextHistory = [
      ...stepHistory,
      {
        step: node?.stepNumber ?? stepHistory.length + 1,
        speakerLine: node?.speakerLine ?? "",
        choice: pickedChoice,
        typedStats: pendingTypedStatsRef.current,
      },
    ];
    pendingTypedStatsRef.current = undefined;
    setStepHistory(nextHistory);

    const nextNodeExists = Boolean(
      pickedChoice.nextNodeId &&
        activeScenario.nodes.some((n) => n.id === pickedChoice.nextNodeId)
    );

    if (nextNodeExists && pickedChoice.nextNodeId) {
      setCurrentNodeId(pickedChoice.nextNodeId);
      setPickedChoice(null);
      if (activeScenario.format === "text") {
        sfx.messageArrive();
      } else {
        sfx.tick(540);
      }
      return;
    }

    // Finished chain - persist score locally
    setCompleted(true);
    setPickedChoice(null);
    sfx.chime();

    const avgScore = Math.round(
      nextHistory.reduce((s, h) => s + h.choice.points, 0) / nextHistory.length
    );
    const groundedCount = nextHistory.filter(
      (h) => h.choice.quality === "grounded"
    ).length;

    const tempSessionId = `temp-practice-${Date.now()}`;
    const optimisticSession: PracticeSessionRecord = {
      id: tempSessionId,
      createdAt: new Date().toISOString(),
      scenarioId: activeScenario.id,
      scenarioTitle: activeScenario.title,
      dimension: activeScenario.dimension,
      score: avgScore,
      groundedChoices: groundedCount,
      totalSteps: nextHistory.length,
      feeling: null,
    };

    try {
      if (isWebMode()) {
        const { session, sessions: updated } = webSavePractice({
          scenarioId: activeScenario.id,
          scenarioTitle: activeScenario.title,
          dimension: activeScenario.dimension,
          score: avgScore,
          groundedChoices: groundedCount,
          totalSteps: nextHistory.length,
        });
        setLastSessionId(session.id);
        setSessions(updated);
      } else {
        setSessions((prev) => [optimisticSession, ...prev]);
        const res = await fetch("/api/practice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scenarioId: activeScenario.id,
            scenarioTitle: activeScenario.title,
            dimension: activeScenario.dimension,
            score: avgScore,
            groundedChoices: groundedCount,
            totalSteps: nextHistory.length,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.id) setLastSessionId(data.id);
          setSessions(data.sessions || []);
        }
      }
    } catch {
      // non-fatal
    }
  }, [activeScenario, currentNodeId, pickedChoice, stepHistory]);

  // Smooth keyboard shortcuts while in an active scenario (1/2/3 in Tap mode, Enter to advance reaction)
  useEffect(() => {
    if (!activeScenario || completed) return;
    const node =
      activeScenario.nodes.find((n) => n.id === currentNodeId) ??
      activeScenario.nodes[0];

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (pickedChoice) {
        if (e.key === "Enter") {
          e.preventDefault();
          void handleAdvance();
        }
        return;
      }

      if (interactionMode === "tap" && ["1", "2", "3"].includes(e.key)) {
        const choice = node.choices[Number(e.key) - 1];
        if (choice) {
          e.preventDefault();
          handleChoose(choice);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeScenario,
    completed,
    currentNodeId,
    handleAdvance,
    handleChoose,
    interactionMode,
    pickedChoice,
  ]);

  const handleSelectPostFeeling = async (feeling: PracticeFeeling) => {
    setPostFeeling(feeling);
    sfx.tick(feeling === "steadier" ? 640 : feeling === "clearer" ? 590 : 510);
    if (!lastSessionId) return;
    try {
      if (isWebMode()) {
        setSessions(webSetPracticeFeeling(lastSessionId, feeling));
      } else {
        const res = await fetch("/api/practice", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: lastSessionId, feeling }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.sessions) setSessions(data.sessions);
        }
      }
    } catch {
      // non-fatal
    }
  };

  const generateCustomScenario = async () => {
    setGenerating(true);
    setGenError(null);
    const targetDim = customDim || recommendedDims[0] || "non_reactive";
    const meta = ASSESSMENT_DIMENSIONS.find((d) => d.id === targetDim);
    sfx.tick(580);
    try {
      const res = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          dimension: targetDim,
          dimensionLabel: meta?.shortLabel || "Non-Reactive",
          situation: customSituation.trim(),
          softSpotTitle: selectedSoftSpot?.title || "",
          softSpotAnchor: selectedSoftSpot?.gentleAnchor || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create scenario");
      if (data.customScenarios) setCustomScenarios(data.customScenarios);
      setCustomModalOpen(false);
      setCustomSituation("");
      setSelectedSoftSpot(null);
      startScenario({ ...data.scenario, format: "scene" });
    } catch (err) {
      setGenError(
        err instanceof Error ? err.message : "Could not create scenario"
      );
    } finally {
      setGenerating(false);
    }
  };

  const deleteCustomScenario = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    sfx.tick(340);
    const snapshot = customScenarios;
    setCustomScenarios((prev) => prev.filter((s) => s.id !== id));
    try {
      const res = await fetch(
        `/api/practice?customScenarioId=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = await res.json();
        setCustomScenarios(data.customScenarios || []);
      } else {
        setCustomScenarios(snapshot);
      }
    } catch {
      setCustomScenarios(snapshot);
    }
  };

  // ==================== UNIFIED ACTIVE SCENARIO PLAYER (TAP + TYPE) ====================
  if (activeScenario && !completed) {
    const node =
      activeScenario.nodes.find((n) => n.id === currentNodeId) ??
      activeScenario.nodes[0];
    const isTextFormat = activeScenario.format === "text";
    const isInitiatingTurn = Boolean(node.initiating || !node.speakerLine.trim());
    const totalTurns = getScenarioStepCount(activeScenario.nodes);
    const currentStep = Math.min(
      totalTurns,
      Math.max(1, stepHistory.length + 1)
    );
    const hasNextTurn = Boolean(
      pickedChoice?.nextNodeId &&
        activeScenario.nodes.some((n) => n.id === pickedChoice.nextNodeId)
    );

    return (
      <motion.div
        key={`scenario-active-${activeScenario.id}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={TRANSITION_PAGE}
        className="max-w-3xl mx-auto space-y-4 sm:space-y-6 py-0.5 sm:py-2"
      >
        {/* Top Bar with live Tap / Type switcher + segmented turn progress */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={exitActiveScenario}
                aria-label="Back to all scenarios"
                className="inline-flex h-7 w-7 sm:h-auto sm:w-auto items-center justify-center rounded-full border border-[var(--border-subtle)] sm:border-0 bg-white/[0.03] sm:bg-transparent text-zinc-400 hover:text-zinc-100 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <div className="min-w-0">
                <div className="truncate text-zinc-200 font-sans text-xs sm:text-[13px] font-medium leading-tight">
                  {activeScenario.title}
                </div>
                <div className="truncate font-sans text-[11px] text-zinc-500 leading-tight mt-0.5">
                  {activeScenario.dimensionLabel}
                </div>
              </div>
            </div>

            <div className="flex items-center shrink-0">
              <div
                role="group"
                aria-label="Interaction mode"
                className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.03] p-0.5 font-sans text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => setPersistedInteractionMode("tap")}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 transition cursor-pointer ${
                    interactionMode === "tap"
                      ? "bg-zinc-100 text-zinc-950 font-medium"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Pointer className="h-2.5 w-2.5" />
                  Tap
                </button>
                <button
                  type="button"
                  onClick={() => setPersistedInteractionMode("type")}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 transition cursor-pointer ${
                    interactionMode === "type"
                      ? "bg-zinc-100 text-zinc-950 font-medium"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Keyboard className="h-2.5 w-2.5" />
                  Type
                </button>
              </div>
            </div>
          </div>

          {/* Segmented turn progress bar */}
          <div
            role="progressbar"
            aria-label={`Turn ${currentStep} of ${totalTurns}`}
            aria-valuemin={1}
            aria-valuemax={totalTurns}
            aria-valuenow={currentStep}
            className="flex items-center gap-1.5"
          >
            {Array.from({ length: totalTurns }).map((_, idx) => {
              const turnNum = idx + 1;
              const isPast = turnNum < currentStep;
              const isCurrent = turnNum === currentStep;
              return (
                <div
                  key={turnNum}
                  className="h-[2.5px] flex-1 overflow-hidden rounded-full bg-zinc-500/25"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isPast
                        ? "w-full bg-zinc-200/75"
                        : isCurrent
                          ? "w-full bg-zinc-100"
                          : "w-0 bg-transparent"
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Visual Cue: Single responsive editorial vignette for in-person scenes; clean context strip for text threads */}
        {!isTextFormat ? (
          <div className="flex justify-center pt-0 sm:pt-1">
            <ScenarioVignette
              scenarioId={activeScenario.id}
              dimension={activeScenario.dimension}
              size="md"
              className="!h-[68px] !w-[114px] sm:!h-[104px] sm:!w-[172px]"
            />
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <MessageCircle className="h-3.5 w-3.5 text-emerald-300/80 shrink-0" />
            <span>{activeScenario.hook}</span>
          </div>
        )}

        {/* Prior Turns Thread (keeps conversation feeling continuous across both formats) */}
        {stepHistory.length > 0 && (
          <div className="space-y-2.5 opacity-75">
            {stepHistory.map((item) => (
              <div key={item.step} className="space-y-1.5">
                {item.speakerLine.trim() && (
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-white/[0.03] px-3.5 py-2 text-xs text-zinc-400 leading-relaxed">
                      {item.speakerLine}
                    </div>
                  </div>
                )}
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-emerald-300/15 bg-emerald-400/[0.07] px-3.5 py-2 text-xs text-zinc-200 leading-relaxed">
                    {item.choice.label}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={node.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TRANSITION_CARD}
            className="space-y-5 sm:space-y-6"
          >
            {/* Scene Context + Active Incoming/Spoken Line (or You-Open Moment on Proactive Turn 1) */}
            {isInitiatingTurn ? (
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-[0.14em] text-emerald-300/80 font-medium pl-0.5">
                  You open the moment
                </div>
                <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.04] px-4 py-3.5 sm:px-5 sm:py-4">
                  <p className="font-serif-soft text-[16px] sm:text-lg text-zinc-100 leading-relaxed">
                    {node.context || activeScenario.hook}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {!isTextFormat && node.context && (
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    {node.context}
                  </p>
                )}
                <div className="space-y-1.5">
                  <div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500 font-medium pl-0.5">
                    {isTextFormat ? "They text" : "They say"}
                  </div>
                  <div className="flex justify-start">
                    <div
                      className={`rounded-2xl rounded-bl-sm border border-white/[0.06] border-l-2 border-l-[var(--text-muted)] bg-white/[0.04] px-4 py-3.5 sm:px-5 sm:py-4 flex items-start justify-between gap-2.5 sm:gap-3 ${
                        isTextFormat ? "max-w-[92%]" : "w-full"
                      }`}
                    >
                      <span className="font-serif-soft text-[17px] sm:text-xl text-zinc-50 leading-snug">
                        {node.speakerLine}
                      </span>
                      <SpeakButton
                        text={node.speakerLine.replace(/^["(]|[")]$/g, "")}
                        variant="subtle"
                        className="shrink-0"
                        title="Listen"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Active Response Area: Tap Choices OR Type Composer (unless reaction is already shown) */}
            {!pickedChoice ? (
              interactionMode === "type" ? (
                <ScenarioTypingComposer
                  turnKey={`${activeScenario.id}-${node.id}`}
                  choices={node.choices}
                  isTextFormat={isTextFormat}
                  onCompleteChoice={(choice, stats) =>
                    handleChoose(choice, stats)
                  }
                />
              ) : (
                <div className="space-y-2 sm:space-y-2.5">
                  <div className="flex items-center justify-between px-0.5 text-[11px] text-zinc-400">
                    <span>
                      {isInitiatingTurn
                        ? isTextFormat
                          ? "What do you text first?"
                          : "How do you open?"
                        : "How do you respond?"}
                    </span>
                    <span className="sm:hidden text-[10px] text-zinc-500">
                      {isInitiatingTurn ? "Tap to open" : "Tap a reply"}
                    </span>
                  </div>
                  {node.choices.map((choice, idx) => (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => handleChoose(choice)}
                      className="group w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] hover:border-[var(--border-strong)] hover:bg-white/[0.05] active:scale-[0.99] px-3.5 py-2.5 sm:px-4 sm:py-3.5 text-left text-zinc-100 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[13px] sm:text-sm leading-snug sm:leading-relaxed">
                          {choice.label}
                        </span>
                        <ChevronRight className="sm:hidden h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 transition shrink-0" />
                        <span className="hidden sm:inline font-mono text-[11px] text-zinc-600 group-hover:text-zinc-300 transition shrink-0">
                          {idx + 1}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : (
              /* User's Chosen/Typed Reply Bubble + Immediate Reaction & Insight */
              <div className="space-y-3">
                <div className="flex justify-end">
                  <div
                    className={`max-w-[90%] rounded-2xl rounded-br-sm border px-4 py-3 text-sm leading-relaxed ${
                      pickedChoice.quality === "grounded"
                        ? "border-emerald-400/40 bg-emerald-500/12 text-emerald-50"
                        : pickedChoice.quality === "mixed"
                          ? "border-amber-400/40 bg-amber-500/10 text-amber-50"
                          : "border-rose-400/40 bg-rose-500/10 text-rose-50"
                    }`}
                  >
                    {pickedChoice.label}
                  </div>
                </div>

                <motion.div
                  ref={reactionCardRef}
                  key={pickedChoice.id}
                  initial={{ opacity: 0, y: 8, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.32, ease: EASE_SILK }}
                  className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-2.5 sm:space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={
                        pickedChoice.quality === "grounded"
                          ? "text-emerald-300 font-medium"
                          : pickedChoice.quality === "mixed"
                            ? "text-amber-200 font-medium"
                            : "text-amber-300/85 font-medium"
                      }
                    >
                      {pickedChoice.quality === "grounded"
                        ? "Grounded"
                        : pickedChoice.quality === "mixed"
                          ? "Getting closer"
                          : "Protective reflex"}
                    </span>
                    {showScores &&
                      pendingTypedStatsRef.current &&
                      pendingTypedStatsRef.current.wpm > 0 && (
                        <span className="font-mono text-[11px] text-zinc-500">
                          {pendingTypedStatsRef.current.wpm} wpm ·{" "}
                          {pendingTypedStatsRef.current.accuracy}%
                        </span>
                      )}
                  </div>
                  <p className="text-[13px] sm:text-sm text-zinc-200 leading-relaxed">
                    {pickedChoice.partnerReaction}
                  </p>
                  <p className="text-xs text-zinc-400 border-l border-white/15 pl-3">
                    {pickedChoice.insight}
                  </p>

                  <div className="pt-1.5 sm:pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleAdvance()}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 sm:py-2 text-xs font-medium hover:bg-white transition cursor-pointer"
                    >
                      {hasNextTurn ? "Next turn" : "Finish"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="hidden sm:flex items-center justify-between border-t border-white/[0.06] pt-4">
          <button
            type="button"
            onClick={exitActiveScenario}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-200 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All scenarios
          </button>
          <span className="text-[11px] text-zinc-500">
            {pickedChoice
              ? "Press Enter to continue"
              : interactionMode === "tap"
                ? "Keys 1-3 to pick · switch to Type anytime"
                : "Switch to Tap anytime"}
          </span>
        </div>
      </motion.div>
    );
  }

  // ==================== UNIFIED SCENARIO COMPLETE SUMMARY ====================
  if (activeScenario && completed) {
    const score = Math.round(
      stepHistory.reduce((s, h) => s + h.choice.points, 0) /
        Math.max(1, stepHistory.length)
    );
    const groundedCount = stepHistory.filter(
      (h) => h.choice.quality === "grounded"
    ).length;
    const typedTurns = stepHistory.filter(
      (h) => h.typedStats && h.typedStats.wpm > 0
    );
    const avgTypedWpm =
      typedTurns.length > 0
        ? Math.round(
            typedTurns.reduce((sum, h) => sum + (h.typedStats?.wpm ?? 0), 0) /
              typedTurns.length
          )
        : null;

    return (
      <motion.div
        key={`scenario-done-${activeScenario.id}`}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={TRANSITION_PAGE}
        className="max-w-3xl mx-auto space-y-5 sm:space-y-8 py-1 sm:py-4"
      >
        <div className="text-center space-y-2 sm:space-y-3">
          <div className="mx-auto flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <Check className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
          </div>
          <div className="text-xs text-zinc-500">
            Rehearsal complete · {activeScenario.dimensionLabel}
          </div>
          {showScores ? (
            <>
              <h1 className="text-3xl font-mono font-medium text-zinc-50">
                {score}%
              </h1>
              <p className="text-xs text-zinc-400">
                {groundedCount} of {stepHistory.length} calm choices
                {avgTypedWpm ? ` · ${avgTypedWpm} wpm` : ""} · Saved privately
              </p>
            </>
          ) : (
            <>
              <h1 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50">
                {groundedCount} of {stepHistory.length} calm replies
              </h1>
              <p className="text-xs text-zinc-400">
                {avgTypedWpm ? `${avgTypedWpm} wpm · ` : ""}Saved privately on this device
              </p>
            </>
          )}
          {activeScenario.closingReply && (
            <div className="pt-2 flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2 text-xs text-zinc-300">
                <MessageCircle className="h-3.5 w-3.5 text-emerald-300/80 shrink-0" />
                <span>&ldquo;{activeScenario.closingReply}&rdquo;</span>
              </div>
            </div>
          )}
        </div>

        {/* Icon-Forward Post-Practice Reflection */}
        <div className="mirror-card rounded-3xl p-4 sm:p-6 text-center space-y-3 sm:space-y-4">
          <div className="space-y-1">
            <h2 className="font-serif-soft text-base sm:text-lg text-zinc-100">
              How did you feel about that?
            </h2>
            <p className="text-xs text-zinc-500">
              Tap whatever fits - just a gentle check-in with yourself.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            {POST_PRACTICE_FEELINGS.map((item) => {
              const Icon = item.icon;
              const active = postFeeling === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPostFeeling(item.id)}
                  className={`flex flex-col items-center justify-center gap-1.5 sm:gap-2 rounded-2xl border px-3 py-3 sm:py-4 transition-all duration-200 cursor-pointer ${
                    active
                      ? `${item.activeRing} scale-[1.02]`
                      : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:border-[var(--border-strong)] hover:bg-white/[0.04]"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-white/[0.04] ${item.iconTone}`}
                  >
                    <Icon className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                  </span>
                  <span className="text-xs font-medium">{item.label}</span>
                </button>
              );
            })}
          </div>

          {postFeeling && (
            <motion.p
              key={postFeeling}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-xs text-zinc-300 pt-0.5"
            >
              {POST_PRACTICE_FEELINGS.find((f) => f.id === postFeeling)?.note}
            </motion.p>
          )}
        </div>

        {/* Collapsible 3-turn recap on mobile; expanded on desktop */}
        <div className="sm:hidden">
          <button
            type="button"
            onClick={() => {
              setShowTurnRecap((v) => !v);
              sfx.tick(520);
            }}
            className="w-full flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-xs text-zinc-300 cursor-pointer"
          >
            <span>Review your {stepHistory.length} turns</span>
            <ChevronDown
              className={`h-4 w-4 text-zinc-500 transition-transform duration-200 ${
                showTurnRecap ? "rotate-180" : ""
              }`}
            />
          </button>
          {showTurnRecap && (
            <div className="mt-2 divide-y divide-white/[0.06] rounded-2xl border border-[var(--border-subtle)] px-4">
              {stepHistory.map((h) => (
                <div key={h.step} className="py-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-zinc-500">Turn {h.step}</span>
                    <span
                      className={
                        h.choice.quality === "grounded"
                          ? "text-emerald-300"
                          : h.choice.quality === "mixed"
                            ? "text-amber-200"
                            : "text-amber-300/85"
                      }
                    >
                      {h.choice.quality === "grounded"
                        ? "Grounded"
                        : h.choice.quality === "mixed"
                          ? "Closer"
                          : "Protective reflex"}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-200">{h.choice.label}</div>
                  <div className="text-[11px] text-zinc-500">
                    {h.choice.insight}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="hidden sm:block divide-y divide-white/[0.06] border-y border-white/[0.06]">
          {stepHistory.map((h) => (
            <div key={h.step} className="py-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-zinc-500">Turn {h.step}</span>
                <span
                  className={
                    h.choice.quality === "grounded"
                      ? "text-emerald-300"
                      : h.choice.quality === "mixed"
                        ? "text-amber-200"
                        : "text-amber-300/85"
                  }
                >
                  {h.choice.quality === "grounded"
                    ? "Grounded"
                    : h.choice.quality === "mixed"
                      ? "Closer"
                      : "Protective reflex"}
                </span>
              </div>
              <div className="text-xs text-zinc-200">{h.choice.label}</div>
              <div className="text-[11px] text-zinc-500">{h.choice.insight}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => void startRandomScenario()}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 sm:py-2 text-xs font-medium hover:bg-white cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Next scenario</span>
          </button>
          <button
            type="button"
            onClick={exitActiveScenario}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2.5 sm:py-2 text-xs text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
          >
            All scenarios
          </button>
          <button
            type="button"
            onClick={() => startScenario(activeScenario)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Try again
          </button>
        </div>
      </motion.div>
    );
  }

  // ==================== UNIFIED SCENARIO PICKER ====================
  if (loading) {
    return (
      <div className="space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="h-8 w-36 rounded-xl mirror-shimmer" />
            <div className="h-4 w-80 max-w-full rounded-lg mirror-shimmer" />
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-32 rounded-full mirror-shimmer" />
            <div className="h-9 w-36 rounded-full mirror-shimmer" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-40 rounded-2xl mirror-shimmer" />
          ))}
        </div>
      </div>
    );
  }

  const avgPracticeScore = sessions.length
    ? Math.round(sessions.reduce((s, r) => s + r.score, 0) / sessions.length)
    : null;

  const bestScoreByScenario = new Map<string, number>();
  for (const s of sessions) {
    const prev = bestScoreByScenario.get(s.scenarioId);
    if (prev === undefined || s.score > prev) {
      bestScoreByScenario.set(s.scenarioId, s.score);
    }
  }

  const orderedDimensions = [...ASSESSMENT_DIMENSIONS].sort((a, b) => {
    const aRec = recommendedDims.includes(a.id) ? 1 : 0;
    const bRec = recommendedDims.includes(b.id) ? 1 : 0;
    return bRec - aRec;
  });

  // 6 Curated Featured Scenarios (1 per skill, adapts cleanly to All / Text / In-Person filter)
  const featuredEntries: CatalogEntry[] = orderedDimensions
    .map((dim) => {
      if (formatFilter === "text") {
        return unifiedCatalog.find(
          (e) =>
            e.format === "text" &&
            e.dimension === dim.id &&
            FEATURED_TEXT_IDS.has(e.id)
        );
      }
      if (formatFilter === "scene") {
        return (
          unifiedCatalog.find(
            (e) =>
              e.format === "scene" &&
              e.dimension === dim.id &&
              e.proactive &&
              e.featured
          ) ??
          unifiedCatalog.find(
            (e) =>
              e.format === "scene" &&
              e.dimension === dim.id &&
              (e.featured || e.chain?.featured)
          )
        );
      }
      // "all": mix 3 text threads + 3 in-person scenes, 1 per skill (includes proactive)
      if (MIXED_FEATURED_TEXT_DIMS.has(dim.id)) {
        return unifiedCatalog.find(
          (e) =>
            e.format === "text" &&
            e.dimension === dim.id &&
            FEATURED_TEXT_IDS.has(e.id)
        );
      }
      return (
        unifiedCatalog.find(
          (e) =>
            e.format === "scene" &&
            e.dimension === dim.id &&
            e.proactive &&
            e.featured
        ) ??
        unifiedCatalog.find(
          (e) =>
            e.format === "scene" &&
            e.dimension === dim.id &&
            (e.featured || e.chain?.featured)
        )
      );
    })
    .filter((e): e is CatalogEntry => Boolean(e));

  const featuredIdSet = new Set(featuredEntries.map((e) => e.id));

  const visibleDimensionGroups = orderedDimensions
    .filter((dim) => dimensionFilter === "all" || dim.id === dimensionFilter)
    .map((dim) => ({
      dim,
      scenarios: unifiedCatalog.filter(
        (s) =>
          s.dimension === dim.id &&
          (formatFilter === "all" || s.format === formatFilter) &&
          // Avoid duplicating featured cards in the full list when viewing "All" unfiltered
          !(dimensionFilter === "all" && featuredIdSet.has(s.id))
      ),
    }))
    .filter((group) => group.scenarios.length > 0);

  const totalVisibleCount =
    (dimensionFilter === "all" ? featuredEntries.length : 0) +
    visibleDimensionGroups.reduce((sum, g) => sum + g.scenarios.length, 0);

  return (
    <div className="space-y-4 sm:space-y-8">
      {/* Desktop Header */}
      <div className="hidden sm:flex items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-baseline gap-3">
            <h1 className="font-sans font-medium text-2xl tracking-tight text-zinc-50">
              Scenarios
            </h1>
            {sessions.length > 0 && !showScores && (
              <span className="text-xs text-zinc-500">
                {sessions.length} rehearsed
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-500">
            Everyday texts and real-life conversations - tap or type calm, honest
            responses.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void startRandomScenario()}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer shrink-0"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Choose for me
          </button>

          {!isWebMode() && (
            <button
              type="button"
              onClick={() => {
                setGenError(null);
                setCustomModalOpen(true);
                sfx.tick(560);
              }}
              aria-label="Build a Custom Scenario"
              title="Custom Scenario"
              className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2 text-xs text-zinc-200 transition cursor-pointer shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Custom Scenario
            </button>
          )}
        </div>
      </div>

      {/* Unified Calm Control Bar (2 clean rows on mobile: Format+Random, then Skills) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          {/* Format Filter: All · Texts · In-person */}
          <div
            role="group"
            aria-label="Filter by scenario format"
            className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-0.5 text-xs shrink-0"
          >
            {(
              [
                { id: "all", mobileLabel: "All", desktopLabel: `All (${unifiedCatalog.length})` },
                { id: "text", mobileLabel: "Texts", desktopLabel: "Texts" },
                { id: "scene", mobileLabel: "In-person", desktopLabel: "In-person" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  sfx.tick(520);
                  setFormatFilter(opt.id);
                  setExpandedMobileGroups({});
                }}
                className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer whitespace-nowrap ${
                  formatFilter === opt.id
                    ? "bg-white/[0.12] text-zinc-100 font-medium"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <span className="sm:hidden">{opt.mobileLabel}</span>
                <span className="hidden sm:inline">{opt.desktopLabel}</span>
              </button>
            ))}
          </div>

          {/* Mobile Random CTA (sole bright primary action on Row 1) */}
          <div className="flex sm:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void startRandomScenario()}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3 py-1.5 text-xs font-medium transition cursor-pointer shrink-0"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Random</span>
            </button>
            {!isWebMode() && (
              <button
                type="button"
                onClick={() => {
                  setGenError(null);
                  setCustomModalOpen(true);
                  sfx.tick(560);
                }}
                aria-label="Build a Custom Scenario"
                title="Custom Scenario"
                className="inline-flex items-center justify-center rounded-full border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] h-8 w-8 text-zinc-200 transition cursor-pointer shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              </button>
            )}
          </div>

          {/* Desktop Tap | Type Toggle (on mobile, lives cleanly inside each active scenario) */}
          <div
            role="group"
            aria-label="Practice interaction mode"
            className="hidden sm:inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-0.5 text-xs shrink-0"
          >
            <button
              type="button"
              onClick={() => setPersistedInteractionMode("tap")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition cursor-pointer ${
                interactionMode === "tap"
                  ? "bg-zinc-100 text-zinc-950 font-medium"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Pointer className="h-3 w-3" />
              Tap
            </button>
            <button
              type="button"
              onClick={() => setPersistedInteractionMode("type")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition cursor-pointer ${
                interactionMode === "type"
                  ? "bg-zinc-100 text-zinc-950 font-medium"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Keyboard className="h-3 w-3" />
              Type
            </button>
          </div>
        </div>

        {/* Calm Skill Filter Pills */}
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-4 px-4 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setDimensionFilter("all");
              setExpandedMobileGroups({});
              sfx.tick(520);
            }}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
              dimensionFilter === "all"
                ? "bg-white/[0.12] text-zinc-100 font-medium border border-[var(--border-strong)]"
                : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200 hover:border-[var(--border-strong)]"
            }`}
          >
            All skills
          </button>
          {orderedDimensions.map((dim) => {
            const active = dimensionFilter === dim.id;
            return (
              <button
                key={dim.id}
                type="button"
                onClick={() => {
                  setDimensionFilter(dim.id);
                  setExpandedMobileGroups({});
                  sfx.tick(540);
                }}
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                  active
                    ? "bg-white/[0.12] text-zinc-100 font-medium border border-[var(--border-strong)]"
                    : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200 hover:border-[var(--border-strong)]"
                }`}
              >
                <DimensionIcon dimension={dim.id} className="h-3 w-3" />
                {dim.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {genError && (
        <div className="text-xs text-rose-300 border border-rose-500/20 bg-rose-500/10 rounded-xl px-4 py-2.5">
          {genError}
        </div>
      )}

      {/* Desktop Stats Bar (shown only when Show Numbers is enabled) */}
      {sessions.length > 0 && showScores && (
        <div className="hidden sm:flex flex-wrap items-center gap-6 border-y border-white/[0.06] py-3.5 text-xs">
          <div>
            <span className="text-zinc-500 mr-2">Practiced</span>
            <span className="font-mono text-zinc-100">{sessions.length}</span>
          </div>
          <div>
            <span className="text-zinc-500 mr-2">Calm avg</span>
            <span className="font-mono text-emerald-300">
              {avgPracticeScore}%
            </span>
          </div>
          <div>
            <span className="text-zinc-500 mr-2">Last</span>
            <span className="text-zinc-300">
              {sessions[0].scenarioTitle} ({sessions[0].score}%)
            </span>
          </div>
        </div>
      )}

      {/* 6 Featured Cards (only when showing All Skills) */}
      {dimensionFilter === "all" && featuredEntries.length > 0 && (
        <section className="space-y-2.5 sm:space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] sm:text-xs uppercase tracking-[0.14em] text-zinc-500 font-medium">
              Featured
            </h2>
            <span className="hidden md:inline text-xs text-zinc-500">
              1 per skill · {interactionMode === "type" ? "Typing mode" : "Tap mode"}
            </span>
          </div>

          <div className="flex md:grid md:grid-cols-2 gap-3 md:gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory scroll-px-4 no-scrollbar -mx-4 px-4 pb-1 md:mx-0 md:px-0 md:scroll-px-0 md:pb-0">
            {featuredEntries.map((scenario, idx) => {
              const isRecommended = recommendedDims.includes(scenario.dimension);
              const isTopPick = idx === 0 && isRecommended;
              const bestScore = bestScoreByScenario.get(scenario.id);

              return (
                <button
                  key={scenario.id}
                  type="button"
                  onMouseEnter={() => {
                    if (scenario.extraMeta) {
                      void prefetchExtraScenarioChunk(scenario.extraMeta.chunk);
                    }
                  }}
                  onClick={() => void startCatalogEntry(scenario)}
                  className="group mirror-card rounded-2xl hover:border-[var(--border-strong)] md:hover:-translate-y-0.5 p-4 md:p-5 text-left transition duration-200 space-y-3 cursor-pointer flex flex-col justify-between w-[80vw] max-w-[286px] md:w-auto md:max-w-none shrink-0 snap-start"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 sm:gap-2 text-zinc-400 min-w-0">
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                            isRecommended
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-emerald-500/12 text-emerald-400"
                          }`}
                        >
                          <DimensionIcon
                            dimension={scenario.dimension}
                            className="h-3 w-3"
                          />
                        </span>
                        <span className="sm:hidden truncate">{scenario.dimensionLabel}</span>
                        <span className="hidden sm:inline">
                          <TermTooltip
                            title={scenario.dimensionLabel}
                            definition={DIMENSION_TOOLTIPS[scenario.dimension]}
                          >
                            <span>{scenario.dimensionLabel}</span>
                          </TermTooltip>
                        </span>
                        {formatFilter === "all" && (
                          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400">
                            {scenario.format === "text" ? (
                              <>
                                <MessageCircle className="h-2.5 w-2.5" />
                                Text
                              </>
                            ) : (
                              <>
                                <Users className="h-2.5 w-2.5" />
                                In-person
                              </>
                            )}
                          </span>
                        )}
                        {scenario.proactive && (
                          <span className="hidden sm:inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300/90">
                            You open
                          </span>
                        )}
                      </span>

                      <span className="md:hidden shrink-0">
                        {isTopPick ? (
                          <span className="text-amber-300 font-medium">
                            Top pick
                          </span>
                        ) : bestScore !== undefined ? (
                          showScores ? (
                            <span className="font-mono text-emerald-300">
                              {bestScore}%
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-300/90">
                              <Check className="h-3 w-3" />
                            </span>
                          )
                        ) : null}
                      </span>

                      {isRecommended && (
                        <span className="hidden md:inline text-amber-300 font-medium">
                          Suggested
                        </span>
                      )}
                    </div>

                    {/* Mobile layout */}
                    <div className="md:hidden space-y-2">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="font-serif-soft text-[17px] leading-snug text-zinc-50 min-w-0 flex-1">
                          {scenario.title}
                        </div>
                        <ScenarioVignette
                          scenarioId={scenario.id}
                          dimension={scenario.dimension}
                          size="sm"
                          className="shrink-0 opacity-85"
                        />
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                        {scenario.hook}
                      </p>
                    </div>

                    {/* Desktop layout */}
                    <div className="hidden md:flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5 flex-1">
                        <div className="font-serif-soft text-lg text-zinc-50 group-hover:text-zinc-100 transition">
                          {scenario.title}
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {scenario.hook}
                        </p>
                      </div>
                      <ScenarioVignette
                        scenarioId={scenario.id}
                        dimension={scenario.dimension}
                        size="sm"
                        className="shrink-0 opacity-85 group-hover:opacity-100 transition-opacity"
                      />
                    </div>
                  </div>

                  {/* Mobile quiet footer (balances card height cleanly, zero hollow void) */}
                  <div className="flex md:hidden items-center justify-between pt-2 text-[11px] text-zinc-500 border-t border-[var(--border-subtle)]">
                    <span className="inline-flex items-center gap-1.5">
                      {scenario.format === "text" ? (
                        <>
                          <MessageCircle className="h-3 w-3 opacity-75" />
                          <span>Text</span>
                        </>
                      ) : (
                        <>
                          <Users className="h-3 w-3 opacity-75" />
                          <span>In-person</span>
                        </>
                      )}
                      <span aria-hidden>·</span>
                      <span>{scenario.proactive ? "You open" : "~1 min"}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                  </div>

                  <div className="hidden md:flex items-center justify-between pt-2 text-xs text-zinc-500 border-t border-[var(--border-subtle)]">
                    <span className="inline-flex items-center gap-1 text-[11px]">
                      {bestScore !== undefined ? (
                        showScores ? (
                          <span className="font-mono">{bestScore}% calm</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-300/90">
                            <Check className="h-3 w-3" /> Rehearsed
                          </span>
                        )
                      ) : (
                        <span className="font-mono">{scenario.durationLabel}</span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 text-zinc-200 font-medium transition">
                      {interactionMode === "type" ? "Type" : "Start"}{" "}
                      <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Saved Custom Scenarios (Local Mac) */}
      {customScenarios.length > 0 && (
        <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5 sm:pt-7">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] sm:text-xs uppercase tracking-[0.14em] text-zinc-500 font-medium">
              Your Custom Scenarios
            </h2>
            <span className="text-xs text-zinc-500">
              {customScenarios.length} saved
            </span>
          </div>

          <div className="mirror-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
            {customScenarios.map((scenario) => {
              const bestScore = bestScoreByScenario.get(scenario.id);
              return (
                <div
                  key={scenario.id}
                  className="group w-full px-4 py-3 sm:px-5 sm:py-4 hover:bg-white/[0.03] transition flex items-center justify-between gap-3 sm:gap-4"
                >
                  <button
                    type="button"
                    onClick={() => startScenario({ ...scenario, format: "scene" })}
                    className="min-w-0 flex-1 text-left space-y-0.5 sm:space-y-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif-soft text-[15px] sm:text-base text-zinc-100 group-hover:text-zinc-50 transition">
                        {scenario.title}
                      </span>
                      <span className="rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400">
                        {scenario.dimensionLabel}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed line-clamp-1 sm:line-clamp-none">
                      {scenario.hook}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                    {bestScore !== undefined &&
                      (showScores ? (
                        <span className="rounded-full bg-emerald-500/12 text-emerald-300 font-mono text-[11px] px-2 py-0.5">
                          {bestScore}%
                        </span>
                      ) : (
                        <span
                          title="Rehearsed"
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-300"
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      ))}
                    <button
                      type="button"
                      onClick={(e) => deleteCustomScenario(scenario.id, e)}
                      className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                      title="Delete custom scenario"
                      aria-label={`Delete ${scenario.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startScenario({ ...scenario, format: "scene" })}
                      aria-label={`Start ${scenario.title}`}
                      className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                    >
                      <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* All Scenarios Grouped by Skill */}
      <section className="space-y-4 sm:space-y-6 border-t border-[var(--border-subtle)] pt-5 sm:pt-7">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[11px] sm:text-lg uppercase sm:normal-case tracking-[0.14em] sm:tracking-normal font-medium sm:font-serif-soft text-zinc-500 sm:text-zinc-100">
            {dimensionFilter === "all" ? "More Scenarios" : "Scenarios"}
          </h2>
          <p className="hidden sm:block text-xs text-zinc-500">
            {totalVisibleCount} total
          </p>
        </div>

        <div className="space-y-5 sm:space-y-6">
          {visibleDimensionGroups.map(({ dim, scenarios }) => {
            const isRecommended = recommendedDims.includes(dim.id);
            const completedCount = scenarios.filter(
              (s) => bestScoreByScenario.get(s.id) !== undefined
            ).length;
            const mobilePreviewLimit = 3;
            const isGroupExpanded =
              dimensionFilter !== "all" || Boolean(expandedMobileGroups[dim.id]);
            const hiddenMobileCount = Math.max(0, scenarios.length - mobilePreviewLimit);

            return (
              <div key={dim.id} className="space-y-2 sm:space-y-2.5">
                <div className="flex items-center justify-between gap-3 px-0.5 sm:px-1">
                  <div className="flex items-center gap-2 sm:gap-2.5 text-xs sm:text-sm">
                    <span
                      className={`inline-flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full ${
                        isRecommended
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-emerald-500/12 text-emerald-400"
                      }`}
                    >
                      <DimensionIcon
                        dimension={dim.id}
                        className="h-3 w-3 sm:h-3.5 sm:w-3.5"
                      />
                    </span>
                    <span className="sm:hidden font-medium text-zinc-200">
                      {dim.shortLabel}
                    </span>
                    <span className="hidden sm:inline">
                      <TermTooltip
                        title={dim.label}
                        definition={DIMENSION_TOOLTIPS[dim.id]}
                      >
                        <span className="font-medium text-zinc-200">
                          {dim.shortLabel}
                        </span>
                      </TermTooltip>
                    </span>
                    {isRecommended && (
                      <span className="hidden sm:inline text-[11px] text-amber-300 font-medium">
                        · Suggested
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono text-[11px] text-zinc-500 ${
                      showScores ? "" : "hidden sm:inline"
                    }`}
                  >
                    {completedCount > 0
                      ? `${completedCount}/${scenarios.length}`
                      : `${scenarios.length}`}
                  </span>
                </div>

                <div className="mirror-card cv-auto rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {scenarios.map((scenario, scIdx) => {
                    const bestScore = bestScoreByScenario.get(scenario.id);
                    const hideOnMobilePreview =
                      !isGroupExpanded && scIdx >= mobilePreviewLimit;
                    return (
                      <button
                        key={scenario.id}
                        type="button"
                        onMouseEnter={() => {
                          if (scenario.extraMeta) {
                            void prefetchExtraScenarioChunk(
                              scenario.extraMeta.chunk
                            );
                          }
                        }}
                        onFocus={() => {
                          if (scenario.extraMeta) {
                            void prefetchExtraScenarioChunk(
                              scenario.extraMeta.chunk
                            );
                          }
                        }}
                        onClick={() => void startCatalogEntry(scenario)}
                        className={`${
                          hideOnMobilePreview ? "hidden sm:flex" : "flex"
                        } group w-full px-4 py-3.5 sm:px-5 sm:py-4 text-left hover:bg-white/[0.03] transition items-center justify-between gap-3 sm:gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="hidden sm:block shrink-0">
                            <ScenarioVignette
                              scenarioId={scenario.id}
                              dimension={scenario.dimension}
                              size="sm"
                              className="opacity-80 group-hover:opacity-100 transition-opacity"
                            />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-serif-soft text-[15px] sm:text-base leading-snug text-zinc-100 group-hover:text-zinc-50 transition truncate">
                                {scenario.title}
                              </span>
                              {formatFilter === "all" && (
                                <>
                                  <span
                                    aria-label={scenario.format === "text" ? "Text" : "In-person"}
                                    className="sm:hidden shrink-0 inline-flex items-center text-zinc-500"
                                  >
                                    {scenario.format === "text" ? (
                                      <MessageCircle className="h-3 w-3" />
                                    ) : (
                                      <Users className="h-3 w-3" />
                                    )}
                                  </span>
                                  <span className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400">
                                    {scenario.format === "text" ? (
                                      <>
                                        <MessageCircle className="h-2.5 w-2.5" />
                                        Text
                                      </>
                                    ) : (
                                      <>
                                        <Users className="h-2.5 w-2.5" />
                                        In-person
                                      </>
                                    )}
                                  </span>
                                </>
                              )}
                              {scenario.proactive && (
                                <span className="shrink-0 inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300/90">
                                  You open
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2 sm:line-clamp-none">
                              {scenario.hook}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                          {bestScore !== undefined ? (
                            showScores ? (
                              <span className="rounded-full bg-emerald-500/12 text-emerald-300 font-mono text-[11px] px-2 sm:px-2.5 py-0.5">
                                {bestScore}%
                              </span>
                            ) : (
                              <span
                                title="Rehearsed"
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-300"
                              >
                                <Check className="h-3 w-3" />
                              </span>
                            )
                          ) : (
                            <span className="hidden sm:inline font-mono text-[11px] text-zinc-500">
                              ~1 min
                            </span>
                          )}
                          <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition" />
                        </div>
                      </button>
                    );
                  })}
                  {hiddenMobileCount > 0 && !isGroupExpanded && (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.tick(500);
                        setExpandedMobileGroups((prev) => ({
                          ...prev,
                          [dim.id]: true,
                        }));
                      }}
                      className="sm:hidden w-full px-4 py-2.5 text-center text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.03] transition cursor-pointer"
                    >
                      Show {hiddenMobileCount} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Custom Scenario Setup Modal (Portaled to document.body) */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {customModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={TRANSITION_BACKDROP}
                onClick={() => {
                  if (!generating) setCustomModalOpen(false);
                }}
                className="fixed inset-0 z-[95] flex items-start justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto overscroll-contain"
              >
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={TRANSITION_MODAL}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-7 shadow-2xl space-y-5 my-auto"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="font-serif-soft text-xl text-zinc-50">
                        Build a Custom Scenario
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Describe a real moment you want to rehearse, or pick one
                        of your Patterns.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => setCustomModalOpen(false)}
                      aria-label="Close"
                      className="rounded-full p-2 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer disabled:opacity-40"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {generating ? (
                    <div className="py-10 text-center space-y-4">
                      <div className="flex items-center justify-center gap-2">
                        {[0, 1, 2].map((i) => (
                          <motion.span
                            key={i}
                            animate={{
                              opacity: [0.3, 0.95, 0.3],
                              scale: [0.88, 1.14, 0.88],
                            }}
                            transition={{
                              duration: 2.0,
                              repeat: Infinity,
                              delay: i * 0.28,
                              ease: "easeInOut",
                            }}
                            className="h-2.5 w-2.5 rounded-full bg-emerald-400/85"
                          />
                        ))}
                      </div>
                      <div className="space-y-1">
                        <div className="font-serif-soft text-lg text-zinc-100 min-h-[1.75rem]">
                          <RotatingCalmText phrases={CUSTOM_SCENARIO_LOADING_PHRASES} />
                        </div>
                        <p className="text-xs text-zinc-500">
                          Running privately on your Mac via Ollama.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <textarea
                        rows={3}
                        value={customSituation}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomSituation(val);
                          setPreviousCustomDraft(null);
                          if (!val.trim()) {
                            setSelectedSoftSpot(null);
                          }
                        }}
                        onKeyDown={(e) =>
                          handleActionModEnter(
                            e,
                            () => void generateCustomScenario(),
                            Boolean(customSituation.trim()) && !generating
                          )
                        }
                        placeholder="e.g., Asking my partner for more quality time, naming a need ahead of a trip, or replying calmly to a tense text..."
                        maxLength={420}
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)] leading-relaxed"
                      />

                      {softSpots.length > 0 && (() => {
                        const q = modalPatternQuery.trim().toLowerCase();
                        const filteredPatterns = showAllModalPatterns
                          ? q
                            ? softSpots.filter((sp) =>
                                sp.title.toLowerCase().includes(q)
                              )
                            : softSpots
                          : selectedSoftSpot &&
                              !softSpots
                                .slice(0, 3)
                                .some((sp) => sp.id === selectedSoftSpot.id)
                            ? [
                                selectedSoftSpot,
                                ...softSpots
                                  .filter((sp) => sp.id !== selectedSoftSpot.id)
                                  .slice(0, 2),
                              ]
                            : softSpots.slice(0, 3);

                        const handleSelectPattern = (spot: SoftSpotRecord) => {
                          const isAlreadySelected = selectedSoftSpot?.id === spot.id;
                          sfx.tick(isAlreadySelected ? 480 : 540);
                          if (isAlreadySelected) {
                            setSelectedSoftSpot(null);
                            if (customSituation.trim() === spot.title.trim()) {
                              setCustomSituation(previousCustomDraft ?? "");
                              setPreviousCustomDraft(null);
                            }
                            return;
                          }

                          const currentTrimmed = customSituation.trim();
                          const matchesExistingPattern = softSpots.some(
                            (sp) => sp.title.trim() === currentTrimmed
                          );
                          if (currentTrimmed && !matchesExistingPattern) {
                            setPreviousCustomDraft(customSituation);
                          }
                          setSelectedSoftSpot(spot);
                          setCustomSituation(spot.title);
                          if (
                            spot.dimension &&
                            ASSESSMENT_DIMENSIONS.some(
                              (d) => d.id === spot.dimension
                            )
                          ) {
                            setCustomDim(spot.dimension as DimensionId);
                          }
                        };

                        return (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs text-zinc-500">
                                  Or start from a Pattern
                                </span>
                                {previousCustomDraft !== null && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sfx.tick(490);
                                      setCustomSituation(previousCustomDraft);
                                      setSelectedSoftSpot(null);
                                      setPreviousCustomDraft(null);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-2 py-0.5 text-[11px] text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
                                  >
                                    <RotateCcw className="h-2.5 w-2.5" />
                                    Undo
                                  </button>
                                )}
                              </div>

                              {softSpots.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sfx.tick(500);
                                    setShowAllModalPatterns((v) => {
                                      if (v) setModalPatternQuery("");
                                      return !v;
                                    });
                                  }}
                                  aria-expanded={showAllModalPatterns}
                                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer shrink-0"
                                >
                                  <span>
                                    {showAllModalPatterns
                                      ? "Show fewer"
                                      : `View all (${softSpots.length})`}
                                  </span>
                                  <ChevronDown
                                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                      showAllModalPatterns ? "rotate-180" : ""
                                    }`}
                                  />
                                </button>
                              )}
                            </div>

                            {showAllModalPatterns && softSpots.length >= 7 && (
                              <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                                <input
                                  type="text"
                                  value={modalPatternQuery}
                                  onChange={(e) => setModalPatternQuery(e.target.value)}
                                  placeholder="Filter patterns..."
                                  aria-label="Filter patterns"
                                  className="w-full rounded-full border border-[var(--border-subtle)] bg-white/[0.025] pl-8 pr-8 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                                />
                                {modalPatternQuery && (
                                  <button
                                    type="button"
                                    onClick={() => setModalPatternQuery("")}
                                    aria-label="Clear pattern search"
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            )}

                            <div
                              className={`rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] divide-y divide-[var(--border-subtle)] overflow-hidden ${
                                showAllModalPatterns
                                  ? "max-h-[216px] overflow-y-auto"
                                  : ""
                              }`}
                            >
                              {filteredPatterns.length === 0 ? (
                                <div className="px-3.5 py-4 text-center space-y-1.5">
                                  <p className="text-xs text-zinc-500">
                                    No matching patterns
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setModalPatternQuery("")}
                                    className="text-xs text-zinc-300 hover:text-zinc-100 underline underline-offset-2 cursor-pointer"
                                  >
                                    Clear filter
                                  </button>
                                </div>
                              ) : (
                                filteredPatterns.map((spot) => {
                                  const active = selectedSoftSpot?.id === spot.id;
                                  return (
                                    <button
                                      key={spot.id}
                                      type="button"
                                      onClick={() => handleSelectPattern(spot)}
                                      aria-pressed={active}
                                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 transition cursor-pointer ${
                                        active
                                          ? "bg-amber-500/[0.12] text-amber-100 font-medium"
                                          : "text-zinc-300 hover:bg-white/[0.045] hover:text-zinc-100"
                                      }`}
                                    >
                                      <span className="flex items-start gap-2 min-w-0">
                                        <Feather
                                          className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                                            active
                                              ? "text-amber-300"
                                              : "text-amber-300/75"
                                          }`}
                                        />
                                        <span className="text-xs sm:text-[13px] leading-snug">
                                          {spot.title}
                                        </span>
                                      </span>
                                      {active && (
                                        <Check className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                                      )}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      <div className="space-y-2">
                        <div className="text-xs text-zinc-500">
                          Skill to practice
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {ASSESSMENT_DIMENSIONS.map((dim) => {
                            const active = customDim === dim.id;
                            return (
                              <button
                                key={dim.id}
                                type="button"
                                onClick={() => {
                                  setCustomDim(dim.id);
                                  sfx.tick(520);
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs border transition cursor-pointer ${
                                  active
                                    ? "border-emerald-400/50 bg-emerald-500/18 text-emerald-100 font-medium"
                                    : "border-transparent bg-white/[0.03] text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                <DimensionIcon
                                  dimension={dim.id}
                                  className="h-3 w-3"
                                />
                                {dim.shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {genError && (
                        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
                          {genError}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                        <Link
                          href="/talk"
                          onClick={() => {
                            setCustomModalOpen(false);
                            sfx.tick(520);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition"
                        >
                          <MessageCircleHeart className="h-3.5 w-3.5 text-emerald-400" />
                          Prefer open conversation? Open Talk →
                        </Link>

                        <button
                          type="button"
                          onClick={generateCustomScenario}
                          className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Create Scenario
                          <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                            {submitShortcut}
                          </kbd>
                        </button>
                      </div>
                    </>
                  )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
