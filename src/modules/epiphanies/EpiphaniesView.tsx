"use client";

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING_PILL, TRANSITION_TAB } from "@/lib/motion";
import {
  Archive,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Layers,
  LayoutGrid,
  List,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
} from "lucide-react";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import type { DistillApplySelection } from "@/components/DistillModal";
import { describeTending, TendingDots } from "@/components/TendingDots";
import { UndoToast } from "@/components/UndoToast";
import { getLocalDateKey } from "@/lib/dateUtils";

const EPIPHANY_VIEW_MODE_KEY = "lovemyself_epiphanies_view_v1";

function formatWarmEntryDate(dateKey: string): string {
  if (!dateKey) return "";
  const today = getLocalDateKey();
  if (dateKey === today) return "Today";
  const parts = dateKey.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  ) {
    return "Yesterday";
  }
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import {
  handleActionModEnter,
  handleFormModEnter,
  useSubmitShortcutLabel,
} from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import {
  isWebMode,
  webAddEpiphany,
  webDeleteEpiphany,
  webGetEpiphanyActivityCounts,
  webListEpiphanies,
  webLoadEpiphanyLibraryState,
  webSaveEpiphanyLibraryState,
  webTendEpiphany,
  webUpdateEpiphany,
} from "@/lib/webStore";
import {
  EPIPHANY_THEMES,
  getThemeMeta,
  type EpiphanyActivityCounts,
  type EpiphanyLibraryState,
  type LibraryEpiphany,
} from "@/modules/epiphanies/themes";
import type { EpiphanyRecord, EpiphanyThemeId } from "@/types/mirror";

const TimelessLibraryPanel = dynamic(
  () =>
    import("@/modules/epiphanies/TimelessLibraryPanel").then(
      (m) => m.TimelessLibraryPanel
    ),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4">
        <div className="h-28 rounded-3xl mirror-shimmer" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-48 rounded-3xl mirror-shimmer" />
          <div className="h-48 rounded-3xl mirror-shimmer" />
        </div>
      </div>
    ),
  }
);
const DistillModal = dynamic(
  () => import("@/components/DistillModal").then((m) => m.DistillModal),
  { ssr: false }
);

const DEFAULT_LIBRARY_STATE: EpiphanyLibraryState = {
  unlockedIds: [],
  lastDailyTurnDate: null,
  browseAll: false,
};

const DEFAULT_COUNTS: EpiphanyActivityCounts = {
  checkIns: 0,
  wins: 0,
  practice: 0,
  assessments: 0,
  personalEpiphanies: 0,
};

const GENTLE_SPARKS = [
  "Someone's tone is usually about their own stress, not my worth.",
  "Pausing for one slow breath feels awkward for 5 seconds and saves hours of repair.",
  "Saying what I mean plainly is kinder than hoping someone guesses.",
];

export function EpiphaniesView() {
  const webMode = isWebMode();
  const submitShortcut = useSubmitShortcutLabel();

  const [tab, setTab] = useState<"mine" | "library">("mine");
  const [epiphanies, setEpiphanies] = useState<EpiphanyRecord[]>([]);
  const [libraryState, setLibraryState] = useState<EpiphanyLibraryState>(
    DEFAULT_LIBRARY_STATE
  );
  const [activityCounts, setActivityCounts] =
    useState<EpiphanyActivityCounts>(DEFAULT_COUNTS);
  const [loading, setLoading] = useState(true);

  // Capture form state
  const [insight, setInsight] = useState("");
  const [context, setContext] = useState("");
  const [theme, setTheme] = useState<EpiphanyThemeId>("perspective");
  const [pinned, setPinned] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [saving, setSaving] = useState(false);

  const epiphanyDraft = useAutoDraft(
    "epiphany_composer",
    { insight, context, theme, pinned },
    { isEmpty: (d) => !d.insight.trim() && !d.context.trim() }
  );

  useEffect(() => {
    const saved = readDraft<{
      insight?: string;
      context?: string;
      theme?: EpiphanyThemeId;
      pinned?: boolean;
    }>("epiphany_composer");
    if (saved?.data && (saved.data.insight?.trim() || saved.data.context?.trim())) {
      if (saved.data.insight) setInsight(saved.data.insight);
      if (saved.data.context) {
        setContext(saved.data.context);
        setShowOptions(true);
      }
      if (saved.data.theme) setTheme(saved.data.theme);
      if (typeof saved.data.pinned === "boolean") setPinned(saved.data.pinned);
      epiphanyDraft.markHydrated(saved.updatedAt);
    } else {
      epiphanyDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Filter, resurfacing, view mode, distill & archive drawer state
  const [themeFilter, setThemeFilter] = useState<"all" | "quiet" | EpiphanyThemeId>("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [viewMode, setViewMode] = useState<"cards" | "list">("cards");
  const [expandedListId, setExpandedListId] = useState<string | null>(null);
  const [resurfaceOffset, setResurfaceOffset] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [distillOpen, setDistillOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(EPIPHANY_VIEW_MODE_KEY);
      if (saved === "cards" || saved === "list") {
        setViewMode(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const changeViewMode = (next: "cards" | "list") => {
    setViewMode(next);
    sfx.tick(510);
    try {
      window.localStorage.setItem(EPIPHANY_VIEW_MODE_KEY, next);
    } catch {
      // ignore
    }
  };

  // Inline editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editInsight, setEditInsight] = useState("");
  const [editContext, setEditContext] = useState("");
  const [editTheme, setEditTheme] = useState<EpiphanyThemeId>("perspective");

  // 5-second Undo delete
  const [pendingDelete, setPendingDelete] = useState<{
    item: EpiphanyRecord;
    index: number;
  } | null>(null);
  const pendingRef = useRef<{ item: EpiphanyRecord; index: number } | null>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commitDelete = (id: string) => {
    if (webMode) {
      webDeleteEpiphany(id);
      return;
    }
    void fetch(`/api/epiphanies/${encodeURIComponent(id)}`, { method: "DELETE" });
  };

  useEffect(() => {
    if (webMode) {
      setEpiphanies(webListEpiphanies());
      setLibraryState(webLoadEpiphanyLibraryState());
      setActivityCounts(webGetEpiphanyActivityCounts());
      setLoading(false);
    } else {
      fetch("/api/epiphanies", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) {
            setEpiphanies(d.epiphanies || []);
            if (d.libraryState) setLibraryState(d.libraryState);
            if (d.activityCounts) setActivityCounts(d.activityCounts);
          }
        })
        .finally(() => setLoading(false));
    }

    return () => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      if (pendingRef.current) {
        commitDelete(pendingRef.current.item.id);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webMode]);

  const activeEpiphanies = useMemo(
    () => epiphanies.filter((e) => !e.archived),
    [epiphanies]
  );

  const archivedEpiphanies = useMemo(
    () => epiphanies.filter((e) => Boolean(e.archived)),
    [epiphanies]
  );

  const quietEpiphanyIds = useMemo(() => {
    const ids = new Set<string>();
    for (const e of activeEpiphanies) {
      if (describeTending(e.tendedCount ?? 0, e.lastTendedAt, e.createdAt).isQuietLately) {
        ids.add(e.id);
      }
    }
    return ids;
  }, [activeEpiphanies]);

  const savedLibraryIds = useMemo(
    () =>
      new Set(
        epiphanies
          .map((e) => e.sourceLibraryId)
          .filter((id): id is string => Boolean(id))
      ),
    [epiphanies]
  );

  const filteredMine = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return activeEpiphanies.filter((e) => {
      if (themeFilter === "quiet" && !quietEpiphanyIds.has(e.id)) return false;
      if (themeFilter !== "all" && themeFilter !== "quiet" && e.theme !== themeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        e.insight.toLowerCase().includes(q) ||
        e.context.toLowerCase().includes(q) ||
        (e.sourceAuthor || "").toLowerCase().includes(q)
      );
    });
  }, [activeEpiphanies, themeFilter, quietEpiphanyIds, deferredSearch]);

  // Gently prioritize quiet/untended past epiphanies when resurfacing
  const resurfacedItem = useMemo(() => {
    if (activeEpiphanies.length < 2) return null;
    const quietPool = activeEpiphanies.filter((e) => quietEpiphanyIds.has(e.id));
    const pool = quietPool.length >= 2 ? quietPool : activeEpiphanies.slice(1);
    const seed = (new Date().getDate() + resurfaceOffset) % pool.length;
    return pool[seed] ?? null;
  }, [activeEpiphanies, quietEpiphanyIds, resurfaceOffset]);

  const handleTend = async (item: EpiphanyRecord) => {
    const now = new Date().toISOString();
    sfx.chime();
    if (webMode) {
      setEpiphanies(webTendEpiphany(item.id));
      return;
    }

    const snapshot = epiphanies;
    setEpiphanies((prev) =>
      prev.map((e) =>
        e.id === item.id
          ? { ...e, tendedCount: (e.tendedCount ?? 0) + 1, lastTendedAt: now }
          : e
      )
    );
    try {
      const res = await fetch(`/api/epiphanies/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "tend" }),
      });
      if (!res.ok) setEpiphanies(snapshot);
    } catch {
      setEpiphanies(snapshot);
    }
  };

  const handleRestoreArchived = async (item: EpiphanyRecord) => {
    sfx.tick(580);
    if (webMode) {
      setEpiphanies(webUpdateEpiphany(item.id, { archived: false }));
      return;
    }
    const snapshot = epiphanies;
    setEpiphanies((prev) =>
      prev.map((e) => (e.id === item.id ? { ...e, archived: false } : e))
    );
    try {
      const res = await fetch(`/api/epiphanies/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: false }),
      });
      if (!res.ok) setEpiphanies(snapshot);
    } catch {
      setEpiphanies(snapshot);
    }
  };

  const handleApplyDistill = async ({ clusters, mode }: DistillApplySelection) => {
    const today = getLocalDateKey();
    const now = new Date().toISOString();

    if (webMode) {
      let nextList = epiphanies;
      for (const c of clusters) {
        const themeCandidate = EPIPHANY_THEMES.some((t) => t.id === c.category)
          ? (c.category as EpiphanyThemeId)
          : "perspective";
        const added = webAddEpiphany({
          insight: c.proposedText,
          context: c.proposedSecondary || "",
          theme: themeCandidate,
          entryDate: today,
          pinned: c.preservePinned,
          tendedCount: c.combinedTendedCount,
          lastTendedAt: c.combinedTendedCount > 0 ? now : null,
        });
        nextList = added.epiphanies;
        for (const sid of c.sourceIds) {
          nextList =
            mode === "archive"
              ? webUpdateEpiphany(sid, { archived: true, pinned: false })
              : webDeleteEpiphany(sid);
        }
      }
      setEpiphanies(nextList);
      setActivityCounts(webGetEpiphanyActivityCounts());
      return;
    }

    await Promise.all(
      clusters.map(async (c) => {
        const themeCandidate = EPIPHANY_THEMES.some((t) => t.id === c.category)
          ? (c.category as EpiphanyThemeId)
          : "perspective";
        await Promise.all([
          fetch("/api/epiphanies", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              insight: c.proposedText,
              context: c.proposedSecondary || "",
              theme: themeCandidate,
              entryDate: today,
              pinned: c.preservePinned,
              tendedCount: c.combinedTendedCount,
              lastTendedAt: c.combinedTendedCount > 0 ? now : null,
            }),
          }),
          ...c.sourceIds.map((sid) =>
            mode === "archive"
              ? fetch(`/api/epiphanies/${encodeURIComponent(sid)}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ archived: true, pinned: false }),
                })
              : fetch(`/api/epiphanies/${encodeURIComponent(sid)}`, {
                  method: "DELETE",
                })
          ),
        ]);
      })
    );

    const refreshed = await fetch("/api/epiphanies", { cache: "no-store" });
    if (refreshed.ok) {
      const d = await refreshed.json();
      setEpiphanies(d.epiphanies || []);
      if (d.activityCounts) setActivityCounts(d.activityCounts);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!insight.trim() || saving) return;

    const payload = {
      insight: insight.trim(),
      context: context.trim(),
      theme,
      entryDate: getLocalDateKey(),
      pinned,
    };

    if (webMode) {
      const res = webAddEpiphany(payload);
      setEpiphanies(res.epiphanies);
      setActivityCounts(webGetEpiphanyActivityCounts());
      setInsight("");
      setContext("");
      setPinned(false);
      setShowOptions(false);
      sfx.chime();
      return;
    }

    const snapshot = epiphanies;
    const optimistic: EpiphanyRecord = {
      id: `temp-epiphany-${Date.now()}`,
      insight: payload.insight,
      context: payload.context,
      theme: payload.theme,
      sourceAuthor: null,
      sourceLibraryId: null,
      entryDate: payload.entryDate,
      pinned: payload.pinned,
      createdAt: new Date().toISOString(),
    };

    setEpiphanies((prev) =>
      [optimistic, ...prev].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (
          b.entryDate.localeCompare(a.entryDate) ||
          b.createdAt.localeCompare(a.createdAt)
        );
      })
    );
    setActivityCounts((prev) => ({
      ...prev,
      personalEpiphanies: prev.personalEpiphanies + 1,
    }));
    epiphanyDraft.clearNow();
    setInsight("");
    setContext("");
    setPinned(false);
    setShowOptions(false);
    sfx.chime();

    setSaving(true);
    try {
      const res = await fetch("/api/epiphanies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setEpiphanies(data.epiphanies || []);
        if (data.activityCounts) setActivityCounts(data.activityCounts);
      } else {
        setEpiphanies(snapshot);
      }
    } catch {
      setEpiphanies(snapshot);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (item: EpiphanyRecord) => {
    sfx.tick(item.pinned ? 460 : 580);
    const snapshot = epiphanies;
    const nextPinned = !item.pinned;
    setEpiphanies((prev) =>
      [...prev]
        .map((e) => (e.id === item.id ? { ...e, pinned: nextPinned } : e))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return (
            b.entryDate.localeCompare(a.entryDate) ||
            b.createdAt.localeCompare(a.createdAt)
          );
        })
    );
    if (webMode) {
      webUpdateEpiphany(item.id, { pinned: nextPinned });
      return;
    }
    try {
      const res = await fetch(`/api/epiphanies/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: nextPinned }),
      });
      if (!res.ok) setEpiphanies(snapshot);
    } catch {
      setEpiphanies(snapshot);
    }
  };

  const startEdit = (item: EpiphanyRecord) => {
    sfx.tick(520);
    setEditingId(item.id);
    setEditInsight(item.insight);
    setEditContext(item.context);
    setEditTheme(item.theme);
  };

  const saveEdit = async (id: string) => {
    if (!editInsight.trim()) return;
    sfx.tick(580);
    const snapshot = epiphanies;
    const nextFields = {
      insight: editInsight.trim(),
      context: editContext.trim(),
      theme: editTheme,
    };
    setEpiphanies((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...nextFields } : e))
    );
    setEditingId(null);
    if (webMode) {
      webUpdateEpiphany(id, nextFields);
      return;
    }
    try {
      const res = await fetch(`/api/epiphanies/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextFields),
      });
      if (!res.ok) setEpiphanies(snapshot);
    } catch {
      setEpiphanies(snapshot);
    }
  };

  const handleDelete = (item: EpiphanyRecord) => {
    const index = epiphanies.findIndex((e) => e.id === item.id);
    if (index === -1) return;

    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingRef.current) {
      commitDelete(pendingRef.current.item.id);
    }

    sfx.tick(340);
    setEpiphanies((prev) => prev.filter((e) => e.id !== item.id));
    const nextPending = { item, index };
    pendingRef.current = nextPending;
    setPendingDelete(nextPending);

    deleteTimerRef.current = setTimeout(() => {
      if (pendingRef.current?.item.id === item.id) {
        commitDelete(item.id);
        pendingRef.current = null;
        setPendingDelete(null);
      }
    }, 5000);
  };

  const handleUndoDelete = () => {
    if (!pendingRef.current) return;
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    const { item, index } = pendingRef.current;
    pendingRef.current = null;
    setPendingDelete(null);
    sfx.tick(560);
    setEpiphanies((prev) => {
      const next = [...prev];
      next.splice(Math.min(index, next.length), 0, item);
      return next;
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      sfx.tick(580);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600);
    } catch {
      // ignore
    }
  };

  // Library handlers
  const handleTurnPage = async (
    libraryId: string,
    usedDailyTurn: boolean,
    todayKey: string
  ) => {
    const nextState: EpiphanyLibraryState = {
      ...libraryState,
      unlockedIds: libraryState.unlockedIds.includes(libraryId)
        ? libraryState.unlockedIds
        : [...libraryState.unlockedIds, libraryId],
      lastDailyTurnDate: usedDailyTurn
        ? todayKey
        : libraryState.lastDailyTurnDate,
    };
    setLibraryState(nextState);

    if (webMode) {
      webSaveEpiphanyLibraryState(nextState);
      return;
    }
    const res = await fetch("/api/epiphanies", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "turn_page",
        libraryId,
        usedDailyTurn,
        todayKey,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      if (d.libraryState) setLibraryState(d.libraryState);
      if (d.activityCounts) setActivityCounts(d.activityCounts);
    }
  };

  const handleToggleBrowseAll = async (browseAll: boolean) => {
    const nextState: EpiphanyLibraryState = { ...libraryState, browseAll };
    setLibraryState(nextState);

    if (webMode) {
      webSaveEpiphanyLibraryState(nextState);
      return;
    }
    const res = await fetch("/api/epiphanies", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_browse_all", browseAll }),
    });
    if (res.ok) {
      const d = await res.json();
      if (d.libraryState) setLibraryState(d.libraryState);
    }
  };

  const handleSaveLibraryItem = async (
    item: LibraryEpiphany,
    personalNote: string
  ) => {
    const payload = {
      insight: item.insight,
      context: personalNote || item.whyItLands,
      theme: item.theme,
      sourceAuthor: item.author,
      sourceLibraryId: item.id,
      entryDate: getLocalDateKey(),
      pinned: false,
    };

    const showSavedToast = (createdId: string | null) => {
      showCalmToast({
        message: "Saved to My Epiphanies",
        tone: "sage",
        link: {
          label: "View",
          onNavigate: () => setTab("mine"),
        },
        undo: createdId
          ? {
              onUndo: async () => {
                if (webMode) {
                  setEpiphanies(webDeleteEpiphany(createdId));
                  setActivityCounts(webGetEpiphanyActivityCounts());
                  return;
                }
                setEpiphanies((prev) => prev.filter((e) => e.id !== createdId));
                setActivityCounts((prev) => ({
                  ...prev,
                  personalEpiphanies: Math.max(0, prev.personalEpiphanies - 1),
                }));
                await fetch(`/api/epiphanies/${encodeURIComponent(createdId)}`, {
                  method: "DELETE",
                }).catch(() => {});
              },
            }
          : undefined,
      });
    };

    if (webMode) {
      const res = webAddEpiphany(payload);
      setEpiphanies(res.epiphanies);
      setActivityCounts(webGetEpiphanyActivityCounts());
      showSavedToast(res.epiphany.id);
      return;
    }

    const snapshot = epiphanies;
    const optimistic: EpiphanyRecord = {
      id: `temp-lib-${Date.now()}`,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    setEpiphanies((prev) => [optimistic, ...prev]);
    setActivityCounts((prev) => ({
      ...prev,
      personalEpiphanies: prev.personalEpiphanies + 1,
    }));

    try {
      const res = await fetch("/api/epiphanies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          epiphany?: { id?: string };
          epiphanies?: EpiphanyRecord[];
          activityCounts?: EpiphanyActivityCounts;
        };
        const list = data.epiphanies || [];
        setEpiphanies(list);
        if (data.activityCounts) setActivityCounts(data.activityCounts);
        const createdId =
          data.epiphany?.id ||
          list.find((e) => e.sourceLibraryId === item.id)?.id ||
          null;
        showSavedToast(createdId);
      } else {
        setEpiphanies(snapshot);
      }
    } catch {
      setEpiphanies(snapshot);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="h-12 w-72 rounded-2xl mirror-shimmer" />
        <div className="h-36 rounded-3xl mirror-shimmer" />
        <div className="h-28 rounded-3xl mirror-shimmer" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5 sm:space-y-8">
      {/* Header + Tucked-Away Library Switcher (clean segmented pill on mobile; editorial header on sm+) */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:border-b sm:border-[var(--border-subtle)] sm:pb-6">
        <div className="hidden sm:block space-y-1.5 min-w-0">
          <h1 className="text-3xl text-zinc-50 leading-tight">
            Epiphanies
          </h1>
          <p className="text-sm text-zinc-400">
            Keep what clicks for you - and explore timeless realizations whenever you&apos;re curious.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs shrink-0 w-full sm:w-auto">
          {[
            { id: "mine" as const, label: `Mine (${activeEpiphanies.length})`, fullLabel: `My Epiphanies (${activeEpiphanies.length})` },
            { id: "library" as const, label: "Library", fullLabel: "Library" },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  sfx.tick(item.id === "library" ? 580 : 520);
                }}
                className={`relative rounded-full px-3 sm:px-4 py-1.5 font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="epiphanies-tab-active"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-full bg-zinc-100"
                  />
                )}
                {item.id === "library" && (
                  <BookOpen className="relative z-10 h-3.5 w-3.5" />
                )}
                <span className="relative z-10 sm:hidden">{item.label}</span>
                <span className="relative z-10 hidden sm:inline">{item.fullLabel}</span>
              </button>
            );
          })}
        </div>
      </header>

      <AnimatePresence mode="wait">
        {tab === "library" ? (
          <motion.div
            key="tab-library"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TRANSITION_TAB}
          >
            <TimelessLibraryPanel
              libraryState={libraryState}
              activityCounts={activityCounts}
              savedLibraryIds={savedLibraryIds}
              onTurnPage={handleTurnPage}
              onToggleBrowseAll={handleToggleBrowseAll}
              onSaveToMine={handleSaveLibraryItem}
            />
          </motion.div>
        ) : (
          <motion.div
            key="tab-mine"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TRANSITION_TAB}
            className="space-y-5 sm:space-y-8"
          >
            {/* 1. Zero-Friction Personal Capture Box */}
            <form
              onSubmit={handleAdd}
              className="mirror-card composer-shell rounded-3xl p-4 sm:p-6 space-y-3 sm:space-y-4"
            >
              {epiphanyDraft.restoredAt && (insight.trim() || context.trim()) && (
                <DraftRestoredPill
                  restoredAt={epiphanyDraft.restoredAt}
                  onDiscard={() => {
                    setInsight("");
                    setContext("");
                    setPinned(false);
                    setShowOptions(false);
                    epiphanyDraft.clearNow();
                    sfx.tick(440);
                  }}
                />
              )}

              <textarea
                rows={2}
                value={insight}
                onChange={(e) => setInsight(e.target.value)}
                onKeyDown={handleFormModEnter}
                placeholder="What clicked for you recently?"
                maxLength={420}
                className="composer-field w-full bg-transparent font-serif-soft text-lg sm:text-xl text-zinc-50 placeholder:text-zinc-500 focus:outline-none resize-none leading-snug"
              />

              {/* Quiet Theme & Optional Context Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      sfx.tick(500);
                      setShowOptions((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-300 transition cursor-pointer"
                  >
                    <span>{getThemeMeta(theme).shortLabel}</span>
                    {showOptions ? (
                      <ChevronUp className="h-3.5 w-3.5 text-zinc-500" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sfx.tick(pinned ? 450 : 560);
                      setPinned((p) => !p);
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs transition cursor-pointer ${
                      pinned
                        ? "border-amber-400/35 bg-amber-500/12 text-amber-200"
                        : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    <Pin className="h-3 w-3" />
                    {pinned ? "Pinned anchor" : "Pin"}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={!insight.trim() || saving}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Keep epiphany"}
                  {!saving && (
                    <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                      {submitShortcut}
                    </kbd>
                  )}
                </button>
              </div>

              <AnimatePresence>
                {showOptions && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="space-y-3 overflow-hidden -mx-1 px-1 pt-2 pb-1"
                  >
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-zinc-500">Theme</div>
                      <div className="flex flex-wrap gap-1.5">
                        {EPIPHANY_THEMES.map((t) => {
                          const active = theme === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                sfx.tick(540);
                                setTheme(t.id);
                              }}
                              className={`rounded-full px-3 py-1 text-xs border transition cursor-pointer ${
                                active
                                  ? "border-zinc-200/40 bg-zinc-100 text-zinc-950 font-medium"
                                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100"
                              }`}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] text-zinc-500">
                        What sparked this? (optional)
                      </div>
                      <input
                        type="text"
                        value={context}
                        onChange={(e) => setContext(e.target.value)}
                        placeholder="A conversation, walk, book, or quiet realization..."
                        maxLength={800}
                        className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </form>

            {/* 2. Gentle Resurfacing Card ("From your past self") */}
            {resurfacedItem && (
              <section className="rounded-3xl border border-emerald-400/20 bg-emerald-500/[0.05] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-[11px] text-emerald-300 font-medium">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      A reminder from your past self · {formatWarmEntryDate(resurfacedItem.entryDate)}
                    </span>
                  </div>
                  <p className="font-serif-soft text-base text-zinc-100 leading-snug">
                    &ldquo;{resurfacedItem.insight}&rdquo;
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                  <TendingDots
                    count={resurfacedItem.tendedCount ?? 0}
                    lastTendedAt={resurfacedItem.lastTendedAt}
                    createdAt={resurfacedItem.createdAt}
                    onTend={() => void handleTend(resurfacedItem)}
                    tendLabel="Lived this"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      sfx.tick(540);
                      setResurfaceOffset((n) => n + 1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3.5 py-1.5 text-xs text-zinc-300 transition cursor-pointer"
                  >
                    <Shuffle className="h-3.5 w-3.5" /> Another
                  </button>
                </div>
              </section>
            )}

            {/* 3. Filter & Running List */}
            {activeEpiphanies.length > 0 ? (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap py-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        sfx.tick(500);
                        setThemeFilter("all");
                      }}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs border transition cursor-pointer ${
                        themeFilter === "all"
                          ? "border-zinc-200/40 bg-zinc-100 text-zinc-950 font-medium"
                          : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-100"
                      }`}
                    >
                      All ({activeEpiphanies.length})
                    </button>
                    {quietEpiphanyIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(510);
                          setThemeFilter(themeFilter === "quiet" ? "all" : "quiet");
                        }}
                        className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs border transition cursor-pointer ${
                          themeFilter === "quiet"
                            ? "border-amber-300/45 bg-amber-500/18 text-amber-100 font-medium"
                            : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-100"
                        }`}
                        title="Epiphanies you haven't tended yet or haven't revisited in 14+ days"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-300/75" />
                        Quiet lately
                      </button>
                    )}
                    {EPIPHANY_THEMES.filter((t) =>
                      activeEpiphanies.some((e) => e.theme === t.id)
                    ).map((t) => {
                      const active = themeFilter === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            sfx.tick(520);
                            setThemeFilter(t.id);
                          }}
                          className={`shrink-0 rounded-full px-3 py-1.5 text-xs border transition cursor-pointer ${
                            active
                              ? "border-zinc-200/40 bg-zinc-100 text-zinc-950 font-medium"
                              : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-100"
                          }`}
                        >
                          {t.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  {activeEpiphanies.length >= 2 && (
                    <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                      {activeEpiphanies.length >= 3 && (
                        <div className="relative flex-1 sm:w-44">
                          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                          <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filter yours..."
                            className="mirror-input w-full rounded-full pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500"
                          />
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                        {activeEpiphanies.length >= 3 && (
                          <button
                            type="button"
                            onClick={() => {
                              sfx.tick(540);
                              setDistillOpen(true);
                            }}
                            title="Gently weave overlapping epiphanies into a shorter list"
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] hover:border-[var(--border-strong)] p-2 sm:px-3 sm:py-1.5 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer shrink-0"
                          >
                            <Layers className="h-3.5 w-3.5 text-emerald-300/85" />
                            <span className="hidden sm:inline">Distill</span>
                          </button>
                        )}
                        <div
                          role="group"
                          aria-label="Epiphanies layout"
                          className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5"
                        >
                          <button
                            type="button"
                            onClick={() => changeViewMode("cards")}
                            aria-label="Card view"
                            aria-pressed={viewMode === "cards"}
                            title="Card view"
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 sm:py-1 text-xs transition cursor-pointer ${
                              viewMode === "cards"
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
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 sm:py-1 text-xs transition cursor-pointer ${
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
                  )}
                </div>

                {viewMode === "cards" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {filteredMine.map((item) => {
                      const meta = getThemeMeta(item.theme);
                      const isEditing = editingId === item.id;

                      return (
                        <article
                          key={item.id}
                          className={`group mirror-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 ${
                            isEditing ? "md:col-span-2" : ""
                          }`}
                        >
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.toneClass}`}
                                >
                                  {meta.shortLabel}
                                </span>
                                {item.sourceAuthor && (
                                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                                    <BookOpen className="h-3 w-3 text-zinc-500" />
                                    {item.sourceAuthor}
                                  </span>
                                )}
                                <span className="text-[11px] text-zinc-500">
                                  {formatWarmEntryDate(item.entryDate)}
                                </span>
                              </div>

                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => void handleCopy(item.id, item.insight)}
                                  title="Copy epiphany"
                                  className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition cursor-pointer"
                                >
                                  {copiedId === item.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEdit(item)}
                                  title="Edit"
                                  className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(item)}
                                  title="Remove"
                                  className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleTogglePin(item)}
                                  title={item.pinned ? "Unpin anchor" : "Pin as anchor"}
                                  className={`rounded-lg p-1.5 transition cursor-pointer ${
                                    item.pinned
                                      ? "text-amber-300 hover:bg-white/[0.06]"
                                      : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                                  }`}
                                >
                                  <Pin className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {isEditing ? (
                              <div className="space-y-3 pt-1">
                                <textarea
                                  rows={2}
                                  value={editInsight}
                                  onChange={(e) => setEditInsight(e.target.value)}
                                  onKeyDown={(e) =>
                                    handleActionModEnter(
                                      e,
                                      () => void saveEdit(item.id),
                                      Boolean(editInsight.trim())
                                    )
                                  }
                                  className="mirror-input w-full rounded-2xl px-3.5 py-2.5 font-serif-soft text-base text-zinc-100 resize-none"
                                />
                                <input
                                  type="text"
                                  value={editContext}
                                  onChange={(e) => setEditContext(e.target.value)}
                                  onKeyDown={(e) =>
                                    handleActionModEnter(
                                      e,
                                      () => void saveEdit(item.id),
                                      Boolean(editInsight.trim())
                                    )
                                  }
                                  placeholder="Context or note (optional)..."
                                  className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-200 placeholder:text-zinc-500"
                                />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <select
                                    value={editTheme}
                                    onChange={(e) =>
                                      setEditTheme(e.target.value as EpiphanyThemeId)
                                    }
                                    className="mirror-input rounded-xl px-3 py-1.5 text-xs text-zinc-200"
                                  >
                                    {EPIPHANY_THEMES.map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {t.label}
                                      </option>
                                    ))}
                                  </select>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingId(null)}
                                      className="rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void saveEdit(item.id)}
                                      className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium cursor-pointer"
                                    >
                                      Save
                                      <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                                        {submitShortcut}
                                      </kbd>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <>
                                <p className="font-serif-soft text-[1.06rem] sm:text-lg text-zinc-50 leading-snug">
                                  {item.insight}
                                </p>
                                {item.context && (
                                  <p className="text-xs text-zinc-400 leading-relaxed border-l border-[var(--border-strong)] pl-3">
                                    {item.context}
                                  </p>
                                )}
                              </>
                            )}
                          </div>

                          {!isEditing && (
                            <div className="pt-2 border-t border-[var(--border-subtle)]/70 flex items-center justify-between gap-2">
                              <TendingDots
                                count={item.tendedCount ?? 0}
                                lastTendedAt={item.lastTendedAt}
                                createdAt={item.createdAt}
                                onTend={() => void handleTend(item)}
                                compact
                              />
                              {quietEpiphanyIds.has(item.id) && (item.tendedCount ?? 0) > 0 && (
                                <span className="text-[11px] text-amber-200/70">
                                  Quiet lately
                                </span>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mirror-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                    {filteredMine.map((item) => {
                      const meta = getThemeMeta(item.theme);
                      const isEditing = editingId === item.id;
                      const isExpanded = expandedListId === item.id || isEditing;

                      return (
                        <div
                          key={item.id}
                          className="group px-4 py-3 transition-colors hover:bg-white/[0.025]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                sfx.tick(500);
                                setExpandedListId((curr) =>
                                  curr === item.id ? null : item.id
                                );
                              }}
                              className="min-w-0 flex-1 text-left space-y-1 cursor-pointer focus:outline-none"
                            >
                              <div className="flex items-start gap-1.5">
                                {item.pinned && (
                                  <Pin className="h-3 w-3 shrink-0 text-amber-300 mt-1" />
                                )}
                                <p
                                  className={`font-serif-soft text-[0.98rem] sm:text-base text-zinc-100 leading-snug ${
                                    isExpanded ? "" : "line-clamp-2"
                                  }`}
                                >
                                  {item.insight}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0 text-[10px] leading-4 ${meta.toneClass}`}
                                >
                                  {meta.shortLabel}
                                </span>
                                {item.sourceAuthor && (
                                  <span className="truncate max-w-[140px]">
                                    {item.sourceAuthor}
                                  </span>
                                )}
                                <span>{formatWarmEntryDate(item.entryDate)}</span>
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => void handleTogglePin(item)}
                                title={item.pinned ? "Unpin anchor" : "Pin as anchor"}
                                className={`rounded-lg p-1.5 transition cursor-pointer ${
                                  item.pinned
                                    ? "text-amber-300"
                                    : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]"
                                }`}
                              >
                                <Pin className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopy(item.id, item.insight)}
                                title="Copy epiphany"
                                className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
                              >
                                {copiedId === item.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedListId(item.id);
                                  startEdit(item);
                                }}
                                title="Edit"
                                className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                title="Remove"
                                className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="pt-3 mt-2.5 border-t border-[var(--border-subtle)]/70 space-y-2.5">
                              {isEditing ? (
                                <div className="space-y-2.5">
                                  <textarea
                                    rows={2}
                                    value={editInsight}
                                    onChange={(e) => setEditInsight(e.target.value)}
                                    onKeyDown={(e) =>
                                      handleActionModEnter(
                                        e,
                                        () => void saveEdit(item.id),
                                        Boolean(editInsight.trim())
                                      )
                                    }
                                    className="mirror-input w-full rounded-2xl px-3.5 py-2.5 font-serif-soft text-base text-zinc-100 resize-none"
                                  />
                                  <input
                                    type="text"
                                    value={editContext}
                                    onChange={(e) => setEditContext(e.target.value)}
                                    placeholder="Context or note (optional)..."
                                    className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-200 placeholder:text-zinc-500"
                                  />
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <select
                                      value={editTheme}
                                      onChange={(e) =>
                                        setEditTheme(e.target.value as EpiphanyThemeId)
                                      }
                                      className="mirror-input rounded-xl px-3 py-1.5 text-xs text-zinc-200"
                                    >
                                      {EPIPHANY_THEMES.map((t) => (
                                        <option key={t.id} value={t.id}>
                                          {t.label}
                                        </option>
                                      ))}
                                    </select>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setEditingId(null)}
                                        className="rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void saveEdit(item.id)}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium cursor-pointer"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {item.context && (
                                    <p className="text-xs text-zinc-400 leading-relaxed border-l border-[var(--border-strong)] pl-3">
                                      {item.context}
                                    </p>
                                  )}
                                  <div className="flex items-center justify-between gap-2">
                                    <TendingDots
                                      count={item.tendedCount ?? 0}
                                      lastTendedAt={item.lastTendedAt}
                                      createdAt={item.createdAt}
                                      onTend={() => void handleTend(item)}
                                      compact
                                    />
                                    {quietEpiphanyIds.has(item.id) &&
                                      (item.tendedCount ?? 0) > 0 && (
                                        <span className="text-[11px] text-amber-200/70">
                                          Quiet lately
                                        </span>
                                      )}
                                  </div>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quiet collapsible drawer for distilled/archived originals */}
                {archivedEpiphanies.length > 0 && (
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
                      <span>Distilled originals ({archivedEpiphanies.length})</span>
                      {showArchived ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {showArchived && (
                      <div className="space-y-2">
                        {archivedEpiphanies.map((orig) => (
                          <div
                            key={orig.id}
                            className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] px-4 py-3 flex items-start justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <p className="font-serif-soft text-sm text-zinc-300 leading-snug">
                                {orig.insight}
                              </p>
                              <div className="text-[11px] text-zinc-500">
                                {getThemeMeta(orig.theme).shortLabel} · {orig.entryDate}
                              </div>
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
            ) : (
              /* Warm Inviting Empty State */
              <section className="mirror-card rounded-3xl p-6 sm:p-8 space-y-6">
                <div className="space-y-1.5">
                  <div className="text-xs text-zinc-500">Your quiet commonplace book</div>
                  <h2 className="font-serif-soft text-xl text-zinc-100">
                    Capture the small truths that change how you move through life
                  </h2>
                  <p className="text-xs text-zinc-400 max-w-xl leading-relaxed">
                    A realization from a hard week, something that clicked on a walk, or a line
                    from history you never want to forget.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] text-zinc-500">
                    Tap an example to start with your own words:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {GENTLE_SPARKS.map((spark) => (
                      <button
                        key={spark}
                        type="button"
                        onClick={() => {
                          sfx.tick(540);
                          setInsight(spark);
                        }}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3.5 py-2 text-left text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
                      >
                        &ldquo;{spark}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between">
                  <span className="text-xs text-zinc-500">
                    Or browse 96 timeless epiphanies from throughout history
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.tick(580);
                      setTab("library");
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                  >
                    Open Library <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </section>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <DistillModal
        open={distillOpen}
        kind="epiphanies"
        items={activeEpiphanies.map((e) => ({
          id: e.id,
          text: e.insight,
          secondary: e.context,
          category: e.theme,
          tendedCount: e.tendedCount ?? 0,
          pinned: e.pinned,
        }))}
        quietIds={quietEpiphanyIds}
        onClose={() => setDistillOpen(false)}
        onApply={handleApplyDistill}
      />

      <UndoToast
        open={Boolean(pendingDelete)}
        message="Epiphany removed."
        onUndo={handleUndoDelete}
        onDismiss={() => {
          if (pendingRef.current) {
            if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
            commitDelete(pendingRef.current.item.id);
            pendingRef.current = null;
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
