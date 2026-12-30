"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Headphones,
  HeartHandshake,
  HelpCircle,
  LayoutGrid,
  LayoutList,
  Pencil,
  Phone,
  Pin,
  PlayCircle,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { GlossaryTerm } from "@/components/TermTooltip";
import {
  EASE_PEACE,
  TRANSITION_PAGE,
  TRANSITION_TAB,
} from "@/lib/motion";
import { handleFormModEnter } from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import {
  isWebMode,
  webAddBookmark,
  webAddConnection,
  webDeleteBookmark,
  webDeleteConnection,
  webListBookmarks,
  webListConnections,
  webListEpiphanies,
  webListSoftSpots,
  webUpdateBookmark,
  webUpdateConnection,
} from "@/lib/webStore";
import type {
  CareConnectionGroup,
  CareConnectionRecord,
  EpiphanyRecord,
  ResourceBookmarkKind,
  ResourceBookmarkRecord,
  ResourceBookmarkStatus,
  SoftSpotRecord,
} from "@/types/mirror";
import {
  CONSULT_QUESTIONS,
  STARTER_BOOKMARKS,
  THERAPIST_DIRECTORIES,
  type StarterBookmarkItem,
} from "./catalog";

type ConnectionsTab = "care" | "circle" | "library";
type CircleSortKey =
  | "updated"
  | "longest_ago"
  | "recent_checkin"
  | "name_asc"
  | "name_desc";
type CircleViewMode = "table" | "cards";

const CIRCLE_SORT_STORAGE_KEY = "lovemyself_circle_sort_v1";
const CIRCLE_VIEW_STORAGE_KEY = "lovemyself_circle_view_v1";
const LIBRARY_VIEW_STORAGE_KEY = "lovemyself_library_view_v1";

const CIRCLE_SORT_OPTIONS: { value: CircleSortKey; label: string }[] = [
  { value: "updated", label: "Last updated" },
  { value: "longest_ago", label: "Longest since catch-up" },
  { value: "recent_checkin", label: "Recent catch-up" },
  { value: "name_asc", label: "Name (A - Z)" },
  { value: "name_desc", label: "Name (Z - A)" },
];

const BOOKMARK_KIND_META: Record<
  ResourceBookmarkKind,
  {
    label: string;
    plural: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
  }
> = {
  book: {
    label: "Book",
    plural: "Books",
    icon: BookOpen,
    tone: "text-amber-200 bg-amber-500/12 border-amber-400/25",
  },
  article: {
    label: "Article",
    plural: "Articles",
    icon: FileText,
    tone: "text-emerald-200 bg-emerald-500/12 border-emerald-400/25",
  },
  video: {
    label: "Video",
    plural: "Videos",
    icon: PlayCircle,
    tone: "text-cyan-200 bg-cyan-500/12 border-cyan-400/25",
  },
  podcast: {
    label: "Podcast",
    plural: "Podcasts",
    icon: Headphones,
    tone: "text-violet-200 bg-violet-500/12 border-violet-400/25",
  },
};

const STATUS_META: Record<
  ResourceBookmarkStatus,
  { label: string; next: ResourceBookmarkStatus; pillClass: string }
> = {
  saved: {
    label: "Saved",
    next: "in_progress",
    pillClass: "border-[var(--border-subtle)] bg-white/[0.03] text-zinc-300",
  },
  in_progress: {
    label: "Exploring",
    next: "finished",
    pillClass: "border-amber-400/30 bg-amber-500/12 text-amber-200",
  },
  finished: {
    label: "Finished",
    next: "saved",
    pillClass: "border-emerald-400/30 bg-emerald-500/12 text-emerald-200",
  },
};

const SUPPORT_ROLE_PRESETS = [
  "Close friend",
  "Family",
  "Partner",
  "Support group",
  "Mentor",
];

const SUPPORT_GROUP_SUGGESTIONS = [
  "Close circle",
  "College",
  "Work",
  "Family",
  "Local",
];

const CIRCLE_TAG_TONES = [
  "border-sky-400/25 bg-sky-500/10 text-sky-200",
  "border-emerald-400/25 bg-emerald-500/10 text-emerald-200",
  "border-violet-400/25 bg-violet-500/10 text-violet-200",
  "border-rose-300/25 bg-rose-400/10 text-rose-200",
  "border-teal-400/25 bg-teal-500/10 text-teal-200",
  "border-indigo-400/25 bg-indigo-500/10 text-indigo-200",
] as const;

function getCircleTagTone(tag: string): string {
  const key = tag.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return CIRCLE_TAG_TONES[hash % CIRCLE_TAG_TONES.length];
}

const CARE_ROLE_PRESETS = [
  "Therapist",
  "Couples therapist",
  "Coach",
  "Psychiatrist",
  "Counselor",
];

function toLocalDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function localOffsetDaysToIso(offsetDays: number): string {
  const now = new Date();
  if (offsetDays === 0) return now.toISOString();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - offsetDays,
    12,
    0,
    0
  );
  return target.toISOString();
}

function daysSinceLocalDay(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const then = new Date(iso);
  if (!Number.isFinite(then.getTime())) return null;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  return Math.max(0, Math.round((startToday - startThen) / 86_400_000));
}

interface ConnectionFreshnessInfo {
  filledDots: number; // 0..5 (5 = fresh, 1 = stale/long ago, 0 = not set)
  tone: "unset" | "fresh" | "warm" | "stale";
  shortLabel: string;
  tooltip: string;
}

function describeConnectionFreshness(iso: string | null | undefined): ConnectionFreshnessInfo {
  const days = daysSinceLocalDay(iso);
  if (days === null || !iso) {
    return {
      filledDots: 0,
      tone: "unset",
      shortLabel: "Not set",
      tooltip: "Set when you last connected",
    };
  }

  const formattedDate = new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

  if (days === 0) {
    return {
      filledDots: 5,
      tone: "fresh",
      shortLabel: "Today",
      tooltip: "Connected today",
    };
  }
  if (days === 1) {
    return {
      filledDots: 5,
      tone: "fresh",
      shortLabel: "Yesterday",
      tooltip: "Connected yesterday",
    };
  }
  if (days <= 3) {
    return {
      filledDots: 5,
      tone: "fresh",
      shortLabel: `${days}d ago`,
      tooltip: `Last connected ${days} days ago (${formattedDate})`,
    };
  }
  if (days <= 10) {
    return {
      filledDots: 4,
      tone: "fresh",
      shortLabel: days < 7 ? `${days}d ago` : "Last week",
      tooltip: `Last connected ${days} days ago (${formattedDate})`,
    };
  }
  if (days <= 21) {
    const weeks = Math.round(days / 7);
    return {
      filledDots: 3,
      tone: "warm",
      shortLabel: `${weeks}w ago`,
      tooltip: `Last connected ${days} days ago (${formattedDate})`,
    };
  }
  if (days <= 45) {
    return {
      filledDots: 2,
      tone: "stale",
      shortLabel: formattedDate,
      tooltip: `Getting quiet - last connected ${days} days ago (${formattedDate})`,
    };
  }
  return {
    filledDots: 1,
    tone: "stale",
    shortLabel: formattedDate,
    tooltip: `Been a while - last connected ${days} days ago (${formattedDate})`,
  };
}

function ConnectionRecencyLabel({ iso }: { iso: string | null | undefined }) {
  const info = describeConnectionFreshness(iso);
  return (
    <span
      title={info.tooltip}
      className={`text-xs ${
        info.tone === "stale"
          ? "text-amber-200/85"
          : info.tone === "unset"
            ? "text-zinc-500"
            : "text-zinc-300"
      }`}
    >
      {info.tone === "stale"
        ? `Been a while · ${info.shortLabel}`
        : info.shortLabel}
    </span>
  );
}

export function ConnectionsView({
  fixedTab,
}: {
  fixedTab?: "library";
} = {}) {
  const router = useRouter();
  const webMode = isWebMode();

  const [tab, setTab] = useState<ConnectionsTab>(fixedTab ?? "care");
  const [loading, setLoading] = useState(true);

  // Sync active sub-section with URL (?tab=care|circle) & sidebar events;
  // redirect legacy /connections?tab=library links cleanly to /library
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (fixedTab === "library") {
      setTab("library");
      return;
    }

    const readFromUrl = () => {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get("tab");
      if (t === "library") {
        router.replace("/library");
        return;
      }
      const next: ConnectionsTab = t === "circle" ? "circle" : "care";
      setTab(next);
      window.dispatchEvent(
        new CustomEvent("lovemyself:connections-tab-changed", {
          detail: { tab: next },
        })
      );
    };
    readFromUrl();

    const onTabEvent = (ev: Event) => {
      const next = (ev as CustomEvent<{ tab?: ConnectionsTab }>).detail?.tab;
      if (next === "library") {
        router.push("/library");
        return;
      }
      if (next === "care" || next === "circle") {
        setTab(next);
        const nextUrl = next === "care" ? "/connections" : `/connections?tab=${next}`;
        try {
          window.history.replaceState(null, "", nextUrl);
        } catch {
          // ignore
        }
        window.dispatchEvent(
          new CustomEvent("lovemyself:connections-tab-changed", {
            detail: { tab: next },
          })
        );
      }
    };

    window.addEventListener("lovemyself:connections-tab", onTabEvent);
    window.addEventListener("popstate", readFromUrl);
    return () => {
      window.removeEventListener("lovemyself:connections-tab", onTabEvent);
      window.removeEventListener("popstate", readFromUrl);
    };
  }, [fixedTab, router]);
  const [connections, setConnections] = useState<CareConnectionRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<ResourceBookmarkRecord[]>([]);

  // Composer state for Care Team & Support Circle
  const [composerGroup, setComposerGroup] = useState<CareConnectionGroup | null>(null);
  const [editingConnId, setEditingConnId] = useState<string | null>(null);
  const [connName, setConnName] = useState("");
  const [connRole, setConnRole] = useState("");
  const [connCadence, setConnCadence] = useState("");
  const [connContact, setConnContact] = useState("");
  const [connUrl, setConnUrl] = useState("");
  const [connNotes, setConnNotes] = useState("");
  const [connNextNotes, setConnNextNotes] = useState("");
  const [connTags, setConnTags] = useState<string[]>([]);
  const [connTagInput, setConnTagInput] = useState("");
  const [savingConn, setSavingConn] = useState(false);

  // Support Circle filtering, sorting, view mode & member detail modal
  const [circleGroupFilter, setCircleGroupFilter] = useState<string>("all");
  const [circleQuery, setCircleQuery] = useState("");
  const [circleSort, setCircleSort] = useState<CircleSortKey>("updated");
  const [circleSortOpen, setCircleSortOpen] = useState(false);
  const [circleViewMode, setCircleViewMode] = useState<CircleViewMode>("table");
  const [detailConnId, setDetailConnId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedSort = window.localStorage.getItem(CIRCLE_SORT_STORAGE_KEY);
      if (
        savedSort === "updated" ||
        savedSort === "longest_ago" ||
        savedSort === "recent_checkin" ||
        savedSort === "name_asc" ||
        savedSort === "name_desc"
      ) {
        setCircleSort(savedSort);
      }
      const savedView = window.localStorage.getItem(CIRCLE_VIEW_STORAGE_KEY);
      if (savedView === "table" || savedView === "cards") {
        setCircleViewMode(savedView);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  const updateCircleSort = useCallback((next: CircleSortKey) => {
    setCircleSort(next);
    setCircleSortOpen(false);
    sfx.tick(500);
    try {
      window.localStorage.setItem(CIRCLE_SORT_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  // Close Sort popover on Escape or outside click
  useEffect(() => {
    if (!circleSortOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCircleSortOpen(false);
    };
    const onClick = () => setCircleSortOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, [circleSortOpen]);

  const updateCircleViewMode = useCallback((next: CircleViewMode) => {
    setCircleViewMode(next);
    setDatePickerConnId(null);
    sfx.tick(510);
    try {
      window.localStorage.setItem(CIRCLE_VIEW_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  // Inline "Bring to next session" drafts keyed by connection ID
  const [sessionDrafts, setSessionDrafts] = useState<Record<string, string>>({});
  const [copyingBriefId, setCopyingBriefId] = useState<string | null>(null);
  const [datePickerConnId, setDatePickerConnId] = useState<string | null>(null);

  // Collapsible Find a Therapist & Consult Questions
  const [showDirectory, setShowDirectory] = useState(false);
  const [showConsultGuide, setShowConsultGuide] = useState(false);

  // Bookmark composer, filter & view mode state
  const [bmFilter, setBmFilter] = useState<ResourceBookmarkKind | "all">("all");
  const [bmQuery, setBmQuery] = useState("");
  const [bmViewMode, setBmViewMode] = useState<"cards" | "list">("cards");
  const [bmComposerOpen, setBmComposerOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(LIBRARY_VIEW_STORAGE_KEY);
      if (saved === "cards" || saved === "list") {
        setBmViewMode(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const updateBmViewMode = useCallback((next: "cards" | "list") => {
    setBmViewMode(next);
    sfx.tick(510);
    try {
      window.localStorage.setItem(LIBRARY_VIEW_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);
  const [editingBmId, setEditingBmId] = useState<string | null>(null);
  const [bmKind, setBmKind] = useState<ResourceBookmarkKind>("book");
  const [bmTitle, setBmTitle] = useState("");
  const [bmAuthor, setBmAuthor] = useState("");
  const [bmUrl, setBmUrl] = useState("");
  const [bmNote, setBmNote] = useState("");
  const [savingBm, setSavingBm] = useState(false);
  const [showStarterShelf, setShowStarterShelf] = useState(false);

  const loadAll = useCallback(async () => {
    if (webMode) {
      const conns = webListConnections();
      const bms = webListBookmarks();
      setConnections(conns);
      setBookmarks(bms);
      setShowDirectory(conns.filter((c) => c.groupType === "care_team").length === 0);
      setShowStarterShelf(bms.length === 0);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/connections", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          connections?: CareConnectionRecord[];
          bookmarks?: ResourceBookmarkRecord[];
        };
        const conns = data.connections || [];
        const bms = data.bookmarks || [];
        setConnections(conns);
        setBookmarks(bms);
        setShowDirectory(conns.filter((c) => c.groupType === "care_team").length === 0);
        setShowStarterShelf(bms.length === 0);
      }
    } catch {
      // non-fatal
    } finally {
      setLoading(false);
    }
  }, [webMode]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const careTeam = useMemo(
    () => connections.filter((c) => c.groupType === "care_team"),
    [connections]
  );
  const supportCircle = useMemo(
    () => connections.filter((c) => c.groupType === "support_circle"),
    [connections]
  );

  // Unique friend groups & member counts across Support Circle
  const circleGroups = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    let untaggedCount = 0;
    for (const c of supportCircle) {
      const list = c.tags || [];
      if (list.length === 0) {
        untaggedCount++;
        continue;
      }
      for (const rawTag of list) {
        const key = rawTag.trim().toLowerCase();
        if (!key) continue;
        const curr = counts.get(key);
        if (curr) curr.count++;
        else counts.set(key, { label: rawTag.trim(), count: 1 });
      }
    }
    const sorted = Array.from(counts.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );
    return { groups: sorted, untaggedCount };
  }, [supportCircle]);

  // Reset group filter if selected group no longer exists
  useEffect(() => {
    if (circleGroupFilter === "all") return;
    if (circleGroupFilter === "__untagged__") {
      if (circleGroups.untaggedCount === 0) setCircleGroupFilter("all");
      return;
    }
    const exists = circleGroups.groups.some(
      (g) => g.label.toLowerCase() === circleGroupFilter.toLowerCase()
    );
    if (!exists) setCircleGroupFilter("all");
  }, [circleGroupFilter, circleGroups]);

  const filteredSupportCircle = useMemo(() => {
    let list = supportCircle;
    if (circleGroupFilter === "__untagged__") {
      list = list.filter((c) => !c.tags || c.tags.length === 0);
    } else if (circleGroupFilter !== "all") {
      const target = circleGroupFilter.toLowerCase();
      list = list.filter((c) =>
        (c.tags || []).some((t) => t.trim().toLowerCase() === target)
      );
    }

    const q = circleQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q) ||
          c.cadence.toLowerCase().includes(q) ||
          c.notes.toLowerCase().includes(q) ||
          (c.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }

    const toTs = (iso: string | null | undefined): number | null => {
      if (!iso) return null;
      const ms = new Date(iso).getTime();
      return Number.isFinite(ms) ? ms : null;
    };

    return [...list].sort((a, b) => {
      // Keep pinned inner-circle anchors gently at the top
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;

      if (circleSort === "name_asc") {
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }
      if (circleSort === "name_desc") {
        return b.name.localeCompare(a.name, undefined, { sensitivity: "base" });
      }
      if (circleSort === "longest_ago") {
        const ta = toTs(a.lastReachedOutAt);
        const tb = toTs(b.lastReachedOutAt);
        if (ta !== null && tb !== null) return ta - tb;
        if (ta !== null) return -1;
        if (tb !== null) return 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }
      if (circleSort === "recent_checkin") {
        const ta = toTs(a.lastReachedOutAt);
        const tb = toTs(b.lastReachedOutAt);
        if (ta !== null && tb !== null) return tb - ta;
        if (ta !== null) return -1;
        if (tb !== null) return 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }
      // Default: Last updated (most recently modified or added first)
      const ua = toTs(a.updatedAt) ?? toTs(a.createdAt) ?? 0;
      const ub = toTs(b.updatedAt) ?? toTs(b.createdAt) ?? 0;
      if (ub !== ua) return ub - ua;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });
  }, [supportCircle, circleGroupFilter, circleQuery, circleSort]);

  const detailConn = useMemo(
    () => (detailConnId ? supportCircle.find((c) => c.id === detailConnId) ?? null : null),
    [detailConnId, supportCircle]
  );

  // Close Support Circle detail modal on Escape
  useEffect(() => {
    if (!detailConnId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDetailConnId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailConnId]);

  const tagSuggestions = useMemo(() => {
    const existingLabels = circleGroups.groups.map((g) => g.label);
    const merged = existingLabels.length > 0 ? existingLabels : [...SUPPORT_GROUP_SUGGESTIONS];
    const selectedSet = new Set(connTags.map((t) => t.toLowerCase()));
    return merged.filter((t) => !selectedSet.has(t.toLowerCase())).slice(0, 8);
  }, [circleGroups.groups, connTags]);

  const addDraftTag = (raw: string) => {
    const clean = raw.trim().replace(/\s+/g, " ").slice(0, 32);
    if (!clean) return;
    setConnTags((prev) => {
      if (prev.length >= 8) return prev;
      if (prev.some((t) => t.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, clean];
    });
    setConnTagInput("");
    sfx.tick(520);
  };

  const removeDraftTag = (tagToRemove: string) => {
    setConnTags((prev) =>
      prev.filter((t) => t.toLowerCase() !== tagToRemove.toLowerCase())
    );
    sfx.tick(450);
  };

  const filteredBookmarks = useMemo(() => {
    const q = bmQuery.trim().toLowerCase();
    return bookmarks.filter((b) => {
      if (bmFilter !== "all" && b.kind !== bmFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.note.toLowerCase().includes(q)
      );
    });
  }, [bookmarks, bmFilter, bmQuery]);

  const savedTitlesLower = useMemo(
    () => new Set(bookmarks.map((b) => b.title.trim().toLowerCase())),
    [bookmarks]
  );

  // ---------- Connection CRUD ----------
  const resetConnComposer = () => {
    setComposerGroup(null);
    setEditingConnId(null);
    setConnName("");
    setConnRole("");
    setConnCadence("");
    setConnContact("");
    setConnUrl("");
    setConnNotes("");
    setConnNextNotes("");
    setConnTags([]);
    setConnTagInput("");
  };

  const openNewConnection = (group: CareConnectionGroup) => {
    sfx.tick(540);
    setEditingConnId(null);
    setConnName("");
    setConnRole("");
    setConnCadence("");
    setConnContact("");
    setConnUrl("");
    setConnNotes("");
    setConnNextNotes("");
    setConnTags(
      group === "support_circle" &&
        circleGroupFilter !== "all" &&
        circleGroupFilter !== "__untagged__"
        ? [circleGroupFilter]
        : []
    );
    setConnTagInput("");
    setComposerGroup(group);
  };

  useEffect(() => {
    if (bookmarks.length < 2) {
      if (bmFilter !== "all") setBmFilter("all");
      if (bookmarks.length === 0 && bmQuery) setBmQuery("");
      return;
    }
    if (bmFilter !== "all" && !bookmarks.some((b) => b.kind === bmFilter)) {
      setBmFilter("all");
    }
  }, [bookmarks, bmFilter, bmQuery]);

  const openEditConnection = (c: CareConnectionRecord) => {
    sfx.tick(520);
    setDetailConnId(null);
    setEditingConnId(c.id);
    setComposerGroup(c.groupType);
    setConnName(c.name);
    setConnRole(c.role);
    setConnCadence(c.cadence);
    setConnContact(c.contactNote);
    setConnUrl(c.url);
    setConnNotes(c.notes);
    setConnNextNotes(c.nextSessionNotes);
    setConnTags(c.tags || []);
    setConnTagInput("");
  };

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerGroup || !connName.trim() || savingConn) return;
    setSavingConn(true);

    // Include any pending typed tag so users don't lose it on submit
    const pendingTag = connTagInput.trim().replace(/\s+/g, " ").slice(0, 32);
    const finalTags =
      pendingTag &&
      connTags.length < 8 &&
      !connTags.some((t) => t.toLowerCase() === pendingTag.toLowerCase())
        ? [...connTags, pendingTag]
        : connTags;

    const payload = {
      entity: "connection" as const,
      groupType: composerGroup,
      name: connName.trim(),
      role: connRole.trim(),
      cadence: connCadence.trim(),
      contactNote: connContact.trim(),
      url: connUrl.trim(),
      notes: connNotes.trim(),
      nextSessionNotes: connNextNotes.trim(),
      tags: finalTags,
    };

    try {
      if (editingConnId) {
        if (webMode) {
          setConnections(webUpdateConnection(editingConnId, payload));
        } else {
          const res = await fetch("/api/connections", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...payload, id: editingConnId }),
          });
          if (res.ok) {
            const data = await res.json();
            setConnections(data.connections || []);
          }
        }
        sfx.chime();
        resetConnComposer();
        return;
      }

      let createdId: string | null = null;
      if (webMode) {
        const res = webAddConnection(payload);
        setConnections(res.connections);
        createdId = res.connection.id;
      } else {
        const res = await fetch("/api/connections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          connection?: CareConnectionRecord;
          connections?: CareConnectionRecord[];
        };
        setConnections(data.connections || []);
        createdId = data.connection?.id ?? null;
      }

      sfx.chime();
      const label =
        composerGroup === "care_team" ? "Added to Care Team" : "Added to Support Circle";
      resetConnComposer();
      showCalmToast({
        message: label,
        tone: "sage",
        undo: createdId
          ? {
              onUndo: async () => {
                if (webMode) {
                  setConnections(webDeleteConnection(createdId!));
                } else {
                  const res = await fetch(
                    `/api/connections?entity=connection&id=${encodeURIComponent(createdId!)}`,
                    { method: "DELETE" }
                  );
                  if (res.ok) {
                    const d = await res.json();
                    setConnections(d.connections || []);
                  }
                }
              },
            }
          : undefined,
      });
    } finally {
      setSavingConn(false);
    }
  };

  const handleSaveNextSessionNotes = async (conn: CareConnectionRecord) => {
    const draft = sessionDrafts[conn.id];
    if (draft === undefined || draft === conn.nextSessionNotes) return;

    if (webMode) {
      setConnections(webUpdateConnection(conn.id, { nextSessionNotes: draft }));
    } else {
      const res = await fetch("/api/connections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "connection",
          id: conn.id,
          nextSessionNotes: draft,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setConnections(d.connections || []);
      }
    }
    sfx.tick(520);
    showCalmToast({
      message: `Saved session notes for ${conn.name}`,
      tone: "sage",
      durationMs: 2400,
    });
  };

  const handleSetLastConnected = async (
    conn: CareConnectionRecord,
    nextIso: string | null,
    toastLabel?: string
  ) => {
    if (nextIso) sfx.chime();
    else sfx.tick(450);

    setDatePickerConnId(null);

    if (webMode) {
      setConnections(webUpdateConnection(conn.id, { lastReachedOutAt: nextIso }));
    } else {
      const res = await fetch("/api/connections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "connection",
          id: conn.id,
          lastReachedOutAt: nextIso,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setConnections(d.connections || []);
      }
    }

    showCalmToast({
      message: nextIso
        ? toastLabel || `Updated last connected with ${conn.name}`
        : `Cleared last connected date for ${conn.name}`,
      tone: nextIso ? "sage" : "calm",
    });
  };

  const handleTogglePinConnection = async (conn: CareConnectionRecord) => {
    const nextPinned = !conn.pinned;
    if (nextPinned) sfx.chime();
    else sfx.tick(450);

    const prev = connections;
    setConnections((list) =>
      list.map((c) => (c.id === conn.id ? { ...c, pinned: nextPinned } : c))
    );

    if (webMode) {
      setConnections(webUpdateConnection(conn.id, { pinned: nextPinned }));
    } else {
      try {
        const res = await fetch("/api/connections", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entity: "connection",
            id: conn.id,
            pinned: nextPinned,
          }),
        });
        if (res.ok) {
          const d = await res.json();
          setConnections(d.connections || []);
        } else {
          setConnections(prev);
          return;
        }
      } catch {
        setConnections(prev);
        return;
      }
    }

    showCalmToast({
      message: nextPinned ? `Pinned ${conn.name} to top` : `Unpinned ${conn.name}`,
      tone: nextPinned ? "sage" : "calm",
      durationMs: 2200,
    });
  };

  const handleDeleteConnection = async (conn: CareConnectionRecord) => {
    const prev = connections;
    setConnections((list) => list.filter((c) => c.id !== conn.id));
    if (detailConnId === conn.id) setDetailConnId(null);
    sfx.tick(380);

    if (webMode) {
      webDeleteConnection(conn.id);
    } else {
      await fetch(
        `/api/connections?entity=connection&id=${encodeURIComponent(conn.id)}`,
        { method: "DELETE" }
      ).catch(() => setConnections(prev));
    }

    showCalmToast({
      message: `Removed ${conn.name}`,
      tone: "calm",
      undo: {
        onUndo: async () => {
          const restorePayload = {
            entity: "connection" as const,
            groupType: conn.groupType,
            name: conn.name,
            role: conn.role,
            cadence: conn.cadence,
            contactNote: conn.contactNote,
            url: conn.url,
            notes: conn.notes,
            nextSessionNotes: conn.nextSessionNotes,
            tags: conn.tags || [],
            lastReachedOutAt: conn.lastReachedOutAt,
          };
          if (webMode) {
            setConnections(webAddConnection(restorePayload).connections);
          } else {
            const res = await fetch("/api/connections", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(restorePayload),
            });
            if (res.ok) {
              const d = await res.json();
              setConnections(d.connections || []);
            }
          }
        },
      },
    });
  };

  /** Compiles a calm, respectful 1-page markdown brief for an upcoming therapy session */
  const handleCopySessionBrief = async (conn: CareConnectionRecord) => {
    setCopyingBriefId(conn.id);
    try {
      let patterns: SoftSpotRecord[] = [];
      let epiphanies: EpiphanyRecord[] = [];

      if (webMode) {
        patterns = webListSoftSpots().slice(0, 4);
        epiphanies = webListEpiphanies().slice(0, 3);
      } else {
        const [pRes, eRes] = await Promise.all([
          fetch("/api/soft-spots", { cache: "no-store" }),
          fetch("/api/epiphanies", { cache: "no-store" }),
        ]);
        if (pRes.ok) {
          const pd = await pRes.json();
          patterns = (pd.softSpots || []).slice(0, 4);
        }
        if (eRes.ok) {
          const ed = await eRes.json();
          epiphanies = (ed.epiphanies || []).slice(0, 3);
        }
      }

      const jottings = (sessionDrafts[conn.id] ?? conn.nextSessionNotes).trim();
      const lines = [
        `# Session Notes for ${conn.name}`,
        `Prepared: ${new Date().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`,
        ``,
      ];

      if (jottings) {
        lines.push(`## What I want to bring up`, jottings, ``);
      }
      if (patterns.length > 0) {
        lines.push(
          `## Active patterns I've been noticing`,
          ...patterns.map(
            (p) =>
              `- **${p.title}** (${p.stage})${p.gentleAnchor ? ` - Anchor: ${p.gentleAnchor}` : ""}`
          ),
          ``
        );
      }
      if (epiphanies.length > 0) {
        lines.push(
          `## Recent realizations`,
          ...epiphanies.map((e) => `- "${e.insight}" (${e.entryDate})`),
          ``
        );
      }

      await navigator.clipboard.writeText(lines.join("\n"));
      sfx.chime();
      showCalmToast({
        message: `Copied session prep brief for ${conn.name}`,
        tone: "sage",
      });
    } catch {
      // ignore clipboard errors
    } finally {
      setCopyingBriefId(null);
    }
  };

  // ---------- Bookmark CRUD ----------
  const resetBmComposer = () => {
    setBmComposerOpen(false);
    setEditingBmId(null);
    setBmKind("book");
    setBmTitle("");
    setBmAuthor("");
    setBmUrl("");
    setBmNote("");
  };

  const openEditBookmark = (b: ResourceBookmarkRecord) => {
    sfx.tick(520);
    setEditingBmId(b.id);
    setBmKind(b.kind);
    setBmTitle(b.title);
    setBmAuthor(b.author);
    setBmUrl(b.url);
    setBmNote(b.note);
    setBmComposerOpen(true);
  };

  const handleSaveBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bmTitle.trim() || savingBm) return;
    setSavingBm(true);

    const payload = {
      entity: "bookmark" as const,
      kind: bmKind,
      title: bmTitle.trim(),
      author: bmAuthor.trim(),
      url: bmUrl.trim(),
      note: bmNote.trim(),
    };

    try {
      if (editingBmId) {
        if (webMode) {
          setBookmarks(webUpdateBookmark(editingBmId, payload));
        } else {
          const res = await fetch("/api/connections", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...payload, id: editingBmId }),
          });
          if (res.ok) {
            const d = await res.json();
            setBookmarks(d.bookmarks || []);
          }
        }
        sfx.chime();
        resetBmComposer();
        return;
      }

      let createdId: string | null = null;
      if (webMode) {
        const res = webAddBookmark(payload);
        setBookmarks(res.bookmarks);
        createdId = res.bookmark.id;
      } else {
        const res = await fetch("/api/connections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return;
        const d = (await res.json()) as {
          bookmark?: ResourceBookmarkRecord;
          bookmarks?: ResourceBookmarkRecord[];
        };
        setBookmarks(d.bookmarks || []);
        createdId = d.bookmark?.id ?? null;
      }

      sfx.chime();
      resetBmComposer();
      showCalmToast({
        message: "Saved to Library",
        tone: "sage",
        undo: createdId
          ? {
              onUndo: async () => {
                if (webMode) {
                  setBookmarks(webDeleteBookmark(createdId!));
                } else {
                  const res = await fetch(
                    `/api/connections?entity=bookmark&id=${encodeURIComponent(createdId!)}`,
                    { method: "DELETE" }
                  );
                  if (res.ok) {
                    const d = await res.json();
                    setBookmarks(d.bookmarks || []);
                  }
                }
              },
            }
          : undefined,
      });
    } finally {
      setSavingBm(false);
    }
  };

  const handleSaveStarter = async (item: StarterBookmarkItem) => {
    const payload = {
      entity: "bookmark" as const,
      kind: item.kind,
      title: item.title,
      author: item.author,
      url: item.url,
      note: item.note,
    };

    let createdId: string | null = null;
    if (webMode) {
      const res = webAddBookmark(payload);
      setBookmarks(res.bookmarks);
      createdId = res.bookmark.id;
    } else {
      const res = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return;
      const d = (await res.json()) as {
        bookmark?: ResourceBookmarkRecord;
        bookmarks?: ResourceBookmarkRecord[];
      };
      setBookmarks(d.bookmarks || []);
      createdId = d.bookmark?.id ?? null;
    }

    sfx.chime();
    showCalmToast({
      message: `Saved "${item.title}"`,
      tone: "sage",
      undo: createdId
        ? {
            onUndo: async () => {
              if (webMode) {
                setBookmarks(webDeleteBookmark(createdId!));
              } else {
                const res = await fetch(
                  `/api/connections?entity=bookmark&id=${encodeURIComponent(createdId!)}`,
                  { method: "DELETE" }
                );
                if (res.ok) {
                  const d = await res.json();
                  setBookmarks(d.bookmarks || []);
                }
              }
            },
          }
        : undefined,
    });
  };

  const handleCycleBookmarkStatus = async (b: ResourceBookmarkRecord) => {
    const nextStatus = STATUS_META[b.status].next;
    sfx.tick(nextStatus === "finished" ? 620 : 520);
    setBookmarks((prev) =>
      prev.map((item) => (item.id === b.id ? { ...item, status: nextStatus } : item))
    );

    if (webMode) {
      setBookmarks(webUpdateBookmark(b.id, { status: nextStatus }));
    } else {
      const res = await fetch("/api/connections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "bookmark",
          id: b.id,
          status: nextStatus,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setBookmarks(d.bookmarks || []);
      }
    }
  };

  const handleTogglePinBookmark = async (b: ResourceBookmarkRecord) => {
    const nextPinned = !b.pinned;
    sfx.tick(nextPinned ? 580 : 440);
    if (webMode) {
      setBookmarks(webUpdateBookmark(b.id, { pinned: nextPinned }));
    } else {
      const res = await fetch("/api/connections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "bookmark",
          id: b.id,
          pinned: nextPinned,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setBookmarks(d.bookmarks || []);
      }
    }
  };

  const handleDeleteBookmark = async (b: ResourceBookmarkRecord) => {
    const prev = bookmarks;
    setBookmarks((list) => list.filter((item) => item.id !== b.id));
    sfx.tick(380);

    if (webMode) {
      webDeleteBookmark(b.id);
    } else {
      await fetch(
        `/api/connections?entity=bookmark&id=${encodeURIComponent(b.id)}`,
        { method: "DELETE" }
      ).catch(() => setBookmarks(prev));
    }

    showCalmToast({
      message: `Removed "${b.title}"`,
      tone: "calm",
      undo: {
        onUndo: async () => {
          const restorePayload = {
            entity: "bookmark" as const,
            kind: b.kind,
            title: b.title,
            author: b.author,
            url: b.url,
            note: b.note,
            status: b.status,
          };
          if (webMode) {
            setBookmarks(webAddBookmark(restorePayload).bookmarks);
          } else {
            const res = await fetch("/api/connections", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(restorePayload),
            });
            if (res.ok) {
              const d = await res.json();
              setBookmarks(d.bookmarks || []);
            }
          }
        },
      },
    });
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="h-12 w-64 rounded-2xl mirror-shimmer" />
        <div className="h-40 rounded-3xl mirror-shimmer" />
        <div className="h-48 rounded-3xl mirror-shimmer" />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-4xl mx-auto space-y-6 sm:space-y-9"
    >
      {/* ==================== ACTIVE SUB-SECTION (switched via sidebar / mobile sheet) ==================== */}
      <AnimatePresence mode="wait">
        {/* ==================== 1. CARE & THERAPY ==================== */}
        {tab === "care" && (
          <motion.div
            key="tab-care"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={TRANSITION_TAB}
            className="space-y-6 sm:space-y-8"
          >
            {/* My Care Team Header */}
            <header className="flex items-center sm:items-end justify-between gap-3 sm:gap-4 sm:border-b sm:border-[var(--border-subtle)] sm:pb-6">
              <div className="space-y-1 min-w-0">
                <span className="sm:hidden text-xs text-zinc-400">
                  {careTeam.length > 0
                    ? `${careTeam.length} in your care team`
                    : "Therapists & coaches"}
                </span>
                <h1 className="hidden sm:block font-serif-soft text-3xl text-zinc-50 leading-tight">
                  Care &amp; Therapy
                </h1>
                <p className="hidden sm:block text-sm text-zinc-400 leading-relaxed max-w-xl">
                  Keep session times, portal links, and notes for your{" "}
                  <GlossaryTerm id="therapy_vs_coaching">therapist or coach</GlossaryTerm>.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  composerGroup === "care_team"
                    ? resetConnComposer()
                    : openNewConnection("care_team")
                }
                className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-2 sm:px-5 sm:py-2.5 text-xs sm:text-sm font-medium transition cursor-pointer shrink-0"
              >
                <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="sm:hidden">Add</span>
                <span className="hidden sm:inline">Add therapist or coach</span>
              </button>
            </header>

            {/* Inline Add / Edit Care Team Form */}
            <AnimatePresence>
              {composerGroup === "care_team" && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.34, ease: EASE_PEACE }}
                  onSubmit={handleSaveConnection}
                  onKeyDown={handleFormModEnter}
                  className="overflow-hidden"
                >
                  <div className="mirror-card rounded-3xl p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="font-serif-soft text-lg text-zinc-100">
                        {editingConnId ? "Edit care team member" : "Add to your care team"}
                      </span>
                      <button
                        type="button"
                        onClick={resetConnComposer}
                        className="rounded-full p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
                        aria-label="Close form"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">Name</span>
                        <input
                          type="text"
                          required
                          autoFocus
                          value={connName}
                          onChange={(e) => setConnName(e.target.value)}
                          placeholder="e.g., Dr. Elena Morales"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>

                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">Role or specialty</span>
                        <input
                          type="text"
                          value={connRole}
                          onChange={(e) => setConnRole(e.target.value)}
                          placeholder="e.g., Therapist · Attachment & IFS"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {CARE_ROLE_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setConnRole(preset)}
                              className="rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </label>

                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">Session rhythm (optional)</span>
                        <input
                          type="text"
                          value={connCadence}
                          onChange={(e) => setConnCadence(e.target.value)}
                          placeholder="e.g., Thursdays at 3pm · Video"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>

                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">
                          Portal or video link (optional)
                        </span>
                        <input
                          type="text"
                          value={connUrl}
                          onChange={(e) => setConnUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>
                    </div>

                    <label className="space-y-1.5 block">
                      <span className="text-xs text-zinc-400">
                        What to bring to your next session (optional)
                      </span>
                      <textarea
                        rows={3}
                        value={connNextNotes}
                        onChange={(e) => setConnNextNotes(e.target.value)}
                        placeholder="A moment, pattern, or question you'd like to talk through together..."
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 leading-relaxed focus:border-[var(--border-strong)] focus:outline-none resize-y"
                      />
                    </label>

                    <div className="flex items-center justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={resetConnComposer}
                        className="rounded-full px-4 py-2 text-sm text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!connName.trim() || savingConn}
                        className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-2.5 text-sm font-medium transition cursor-pointer disabled:opacity-40"
                      >
                        {editingConnId ? "Save changes" : "Save to care team"}
                      </button>
                    </div>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Care Team Cards OR Calm Empty Invitation */}
            {careTeam.length === 0 ? (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.015] p-8 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-300">
                  <HeartHandshake className="h-5 w-5" />
                </div>
                <h3 className="font-serif-soft text-xl text-zinc-100">
                  No one added to your care team yet
                </h3>
                <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Add a therapist, counselor, or coach to keep session prep notes and one-click
                  briefs ready before your appointments.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {careTeam.map((conn) => {
                  const nextDraft = sessionDrafts[conn.id] ?? conn.nextSessionNotes;
                  const dirty =
                    sessionDrafts[conn.id] !== undefined &&
                    sessionDrafts[conn.id] !== conn.nextSessionNotes;
                  return (
                    <div
                      key={conn.id}
                      className="mirror-card rounded-3xl p-6 space-y-5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="font-serif-soft text-2xl text-zinc-50">
                              {conn.name}
                            </h3>
                            {conn.role && (
                              <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-0.5 text-xs text-emerald-200">
                                {conn.role}
                              </span>
                            )}
                          </div>
                          {conn.cadence && (
                            <div className="inline-flex items-center gap-1.5 text-sm text-zinc-400">
                              <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                              <span>{conn.cadence}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {conn.url && (
                            <a
                              href={conn.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] px-3.5 py-2 sm:py-1.5 text-xs text-zinc-200 transition"
                            >
                              Portal <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopySessionBrief(conn)}
                            disabled={copyingBriefId === conn.id}
                            title="Copy your next-session notes, active patterns, and recent realizations as a clean brief"
                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/18 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-emerald-200 transition cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy session brief
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditConnection(conn)}
                            aria-label={`Edit ${conn.name}`}
                            className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteConnection(conn)}
                            aria-label={`Remove ${conn.name}`}
                            className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Living "Bring to next session" notepad */}
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs uppercase tracking-[0.12em] text-zinc-500">
                            Bring to next session
                          </span>
                          {dirty && (
                            <button
                              type="button"
                              onClick={() => void handleSaveNextSessionNotes(conn)}
                              className="inline-flex items-center gap-1 text-xs text-emerald-300 hover:text-emerald-200 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" /> Save note
                            </button>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          value={nextDraft}
                          onChange={(e) =>
                            setSessionDrafts((prev) => ({
                              ...prev,
                              [conn.id]: e.target.value,
                            }))
                          }
                          onBlur={() => void handleSaveNextSessionNotes(conn)}
                          placeholder="Jot down anything you want to explore in your next session..."
                          className="w-full bg-transparent text-sm text-zinc-200 placeholder:text-zinc-500 leading-relaxed focus:outline-none resize-y"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Find a Therapist Directory (Collapsible, Warm & Curated) */}
            <section className="border-t border-[var(--border-subtle)] pt-6 space-y-4">
              <button
                type="button"
                onClick={() => {
                  setShowDirectory((v) => !v);
                  sfx.tick(500);
                }}
                className="flex w-full items-center justify-between gap-3 text-left group cursor-pointer"
              >
                <div className="space-y-0.5">
                  <div className="font-serif-soft text-xl text-zinc-100 group-hover:text-zinc-50 transition">
                    Looking for a therapist?
                  </div>
                  <p className="text-sm text-zinc-400">
                    Trusted directories and gentle questions for an introductory call.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm text-zinc-400 group-hover:text-zinc-100 transition shrink-0">
                  <span>{showDirectory ? "Hide" : "Explore"}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-300 ${
                      showDirectory ? "rotate-180" : "rotate-0"
                    }`}
                  />
                </span>
              </button>

              <AnimatePresence initial={false}>
                {showDirectory && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.36, ease: EASE_PEACE }}
                    className="overflow-hidden space-y-5 pt-2"
                  >
                    <p className="text-xs text-zinc-500">
                      Many therapists offer a{" "}
                      <GlossaryTerm id="sliding_scale">sliding scale</GlossaryTerm> if
                      standard session rates feel out of reach.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {THERAPIST_DIRECTORIES.map((dir) => (
                        <a
                          key={dir.id}
                          href={dir.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group mirror-card rounded-2xl p-5 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-serif-soft text-lg text-zinc-100 group-hover:text-zinc-50">
                                {dir.name}
                              </span>
                              <ArrowUpRight className="h-4 w-4 text-zinc-500 group-hover:text-emerald-300 transition shrink-0" />
                            </div>
                            <div className="text-xs text-emerald-300/85">
                              {dir.focus}
                            </div>
                            <p className="text-sm text-zinc-400 leading-relaxed pt-0.5">
                              {dir.description}
                            </p>
                          </div>
                        </a>
                      ))}
                    </div>

                    {/* 3 Gentle Consult Questions */}
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-5 space-y-3">
                      <button
                        type="button"
                        onClick={() => {
                          setShowConsultGuide((v) => !v);
                          sfx.tick(500);
                        }}
                        className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 text-sm font-medium text-zinc-200">
                          <HelpCircle className="h-4 w-4 text-emerald-300/85" />
                          3 gentle questions to ask in a free 15-minute intro call
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 text-zinc-500 transition-transform duration-300 ${
                            showConsultGuide ? "rotate-180" : "rotate-0"
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {showConsultGuide && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.3, ease: EASE_PEACE }}
                            className="overflow-hidden space-y-3 pt-2 border-t border-[var(--border-subtle)]"
                          >
                            {CONSULT_QUESTIONS.map((q, idx) => (
                              <div key={idx} className="space-y-1">
                                <div className="font-serif-soft text-base text-zinc-100">
                                  &ldquo;{q.question}&rdquo;
                                </div>
                                <p className="text-xs text-zinc-400 leading-relaxed">
                                  {q.why}
                                </p>
                              </div>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* Quiet Immediate Support Footer */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-zinc-400">
              <span className="inline-flex items-center gap-2">
                <Phone className="h-4 w-4 text-emerald-300/80 shrink-0" />
                <span>
                  Need immediate human support? Call or text{" "}
                  <strong className="text-zinc-200 font-medium">988</strong> (US/Canada) or text{" "}
                  <strong className="text-zinc-200 font-medium">HOME to 741741</strong>.
                </span>
              </span>
              <a
                href="https://findahelpline.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-zinc-300 hover:text-zinc-50 transition shrink-0"
              >
                International helplines <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </motion.div>
        )}

        {/* ==================== 2. SUPPORT CIRCLE ==================== */}
        {tab === "circle" && (
          <motion.div
            key="tab-circle"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={TRANSITION_TAB}
            className="space-y-5 sm:space-y-7"
          >
            <header className="flex items-center sm:items-end justify-between gap-3 sm:gap-4 sm:border-b sm:border-[var(--border-subtle)] sm:pb-6">
              <div className="space-y-1 min-w-0">
                <span className="sm:hidden text-xs text-zinc-400">
                  {supportCircle.length > 0
                    ? `${supportCircle.length} ${supportCircle.length === 1 ? "person" : "people"} in your circle`
                    : "Friends, family & mentors"}
                </span>
                <h1 className="hidden sm:block font-serif-soft text-3xl text-zinc-50 leading-tight">
                  Support Circle
                </h1>
                <p className="hidden sm:block text-sm text-zinc-400 leading-relaxed max-w-xl">
                  Friends, family, mentors, or{" "}
                  <GlossaryTerm id="support_group">support groups</GlossaryTerm> you feel
                  safe leaning on - practicing quiet{" "}
                  <GlossaryTerm id="vulnerability">vulnerability</GlossaryTerm> at your own pace.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  composerGroup === "support_circle"
                    ? resetConnComposer()
                    : openNewConnection("support_circle")
                }
                className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-2 sm:px-5 sm:py-2.5 text-xs sm:text-sm font-medium transition cursor-pointer shrink-0"
              >
                <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="sm:hidden">Add</span>
                <span className="hidden sm:inline">Add person or group</span>
              </button>
            </header>

            {/* Inline Add / Edit Support Circle Form */}
            <AnimatePresence>
              {composerGroup === "support_circle" && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.34, ease: EASE_PEACE }}
                  onSubmit={handleSaveConnection}
                  onKeyDown={handleFormModEnter}
                  className="overflow-hidden"
                >
                  <div className="mirror-card rounded-3xl p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="font-serif-soft text-lg text-zinc-100">
                        {editingConnId ? "Edit connection" : "Add to your support circle"}
                      </span>
                      <button
                        type="button"
                        onClick={resetConnComposer}
                        className="rounded-full p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
                        aria-label="Close form"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">Name or group</span>
                        <input
                          type="text"
                          required
                          autoFocus
                          value={connName}
                          onChange={(e) => setConnName(e.target.value)}
                          placeholder="e.g., Maya or Tuesday Support Group"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>

                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">Relationship</span>
                        <input
                          type="text"
                          value={connRole}
                          onChange={(e) => setConnRole(e.target.value)}
                          placeholder="e.g., Close friend"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {SUPPORT_ROLE_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setConnRole(preset)}
                              className="rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </label>

                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">
                          Meeting rhythm or best way to reach (optional)
                        </span>
                        <input
                          type="text"
                          value={connCadence}
                          onChange={(e) => setConnCadence(e.target.value)}
                          placeholder="e.g., Coffee walks, or Tuesdays 7pm"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>

                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">Group or meeting link (optional)</span>
                        <input
                          type="text"
                          value={connUrl}
                          onChange={(e) => setConnUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>
                    </div>

                    {/* Friend groups / tags */}
                    <div className="space-y-2">
                      <span className="text-xs text-zinc-400 block">
                        Friend groups or circles (optional)
                      </span>

                      {connTags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {connTags.map((tag) => (
                            <span
                              key={tag}
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${getCircleTagTone(
                                tag
                              )}`}
                            >
                              <span>{tag}</span>
                              <button
                                type="button"
                                onClick={() => removeDraftTag(tag)}
                                aria-label={`Remove group ${tag}`}
                                className="rounded-full p-0.5 hover:bg-white/10 transition cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={32}
                          value={connTagInput}
                          onChange={(e) => setConnTagInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === ",") {
                              e.preventDefault();
                              addDraftTag(connTagInput);
                            }
                          }}
                          placeholder="e.g., College friends, Climbing crew, Work..."
                          className="flex-1 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => addDraftTag(connTagInput)}
                          disabled={!connTagInput.trim() || connTags.length >= 8}
                          className="rounded-full border border-[var(--border-subtle)] bg-white/[0.04] hover:bg-white/[0.08] px-3.5 py-2 text-xs text-zinc-200 transition cursor-pointer disabled:opacity-40 shrink-0"
                        >
                          + Add group
                        </button>
                      </div>

                      {tagSuggestions.length > 0 && connTags.length < 8 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {tagSuggestions.map((sug) => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => addDraftTag(sug)}
                              className="rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
                            >
                              + {sug}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <label className="space-y-1.5 block">
                      <span className="text-xs text-zinc-400">
                        How they help or what feels grounding together
                      </span>
                      <textarea
                        rows={3}
                        value={connNotes}
                        onChange={(e) => setConnNotes(e.target.value)}
                        placeholder="e.g., Great listener who helps me laugh and zoom out without trying to fix everything."
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 leading-relaxed focus:border-[var(--border-strong)] focus:outline-none resize-y"
                      />
                    </label>

                    <div className="flex items-center justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={resetConnComposer}
                        className="rounded-full px-4 py-2 text-sm text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!connName.trim() || savingConn}
                        className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-2.5 text-sm font-medium transition cursor-pointer disabled:opacity-40"
                      >
                        {editingConnId ? "Save changes" : "Add to circle"}
                      </button>
                    </div>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {supportCircle.length === 0 ? (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.015] p-8 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-200">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="font-serif-soft text-xl text-zinc-100">
                  Who feels safe to lean on?
                </h3>
                <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Naming 2 or 3 trusted people or a{" "}
                  <GlossaryTerm id="support_group">support group</GlossaryTerm> makes it
                  much easier to reach out on tender days instead of carrying everything alone.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {/* Quiet Utility Bar: Search (when 4+), Sort & Table/Cards Toggle */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="w-full sm:flex-1 sm:min-w-[180px] sm:max-w-xs">
                    {supportCircle.length >= 4 ? (
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                        <input
                          type="text"
                          value={circleQuery}
                          onChange={(e) => setCircleQuery(e.target.value)}
                          placeholder="Find a person, group, or note..."
                          aria-label="Filter support circle"
                          className="w-full rounded-full border border-[var(--border-subtle)] bg-white/[0.025] pl-9 pr-9 py-2 sm:py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none transition"
                        />
                        {circleQuery && (
                          <button
                            type="button"
                            onClick={() => setCircleQuery("")}
                            aria-label="Clear search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="hidden sm:inline text-xs text-zinc-500">
                        {supportCircle.length}{" "}
                        {supportCircle.length === 1 ? "person" : "people"} in your circle
                      </span>
                    )}
                  </div>

                  <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2">
                    {/* Calm Custom Sort Menu (no browser double-caret quirks) */}
                    <div
                      className="relative"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCircleSortOpen((o) => !o);
                          sfx.tick(480);
                        }}
                        aria-haspopup="listbox"
                        aria-expanded={circleSortOpen}
                        aria-label="Sort support circle"
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:border-[var(--border-strong)] px-3.5 py-2 sm:px-3 sm:py-1.5 text-xs text-zinc-200 transition cursor-pointer"
                      >
                        <ArrowUpDown className="h-3 w-3 text-zinc-400" />
                        <span>
                          {CIRCLE_SORT_OPTIONS.find((o) => o.value === circleSort)?.label ??
                            "Last updated"}
                        </span>
                        <ChevronDown
                          className={`h-3 w-3 text-zinc-500 transition-transform duration-200 ${
                            circleSortOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      <AnimatePresence>
                        {circleSortOpen && (
                          <motion.div
                            role="listbox"
                            aria-label="Sort support circle by"
                            initial={{ opacity: 0, y: 4, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 4, scale: 0.98 }}
                            transition={{ duration: 0.16, ease: EASE_PEACE }}
                            className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 z-30 w-52 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card-solid)] p-1.5 shadow-xl"
                          >
                            {CIRCLE_SORT_OPTIONS.map((opt) => {
                              const active = opt.value === circleSort;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  role="option"
                                  aria-selected={active}
                                  onClick={() => updateCircleSort(opt.value)}
                                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 sm:py-2 text-xs text-left transition cursor-pointer ${
                                    active
                                      ? "bg-[var(--bg-elevated)] text-zinc-50 font-medium"
                                      : "text-zinc-300 hover:bg-white/[0.05] hover:text-zinc-100"
                                  }`}
                                >
                                  <span>{opt.label}</span>
                                  {active && (
                                    <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Segmented Table / Compact Cards Switch */}
                    <div
                      role="group"
                      aria-label="Support circle layout"
                      className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => updateCircleViewMode("table")}
                        aria-pressed={circleViewMode === "table"}
                        title="Compact table view"
                        className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs transition cursor-pointer ${
                          circleViewMode === "table"
                            ? "border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium shadow-xs"
                            : "border border-transparent text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <LayoutList className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Table</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCircleViewMode("cards")}
                        aria-pressed={circleViewMode === "cards"}
                        title="Compact cards view"
                        className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs transition cursor-pointer ${
                          circleViewMode === "cards"
                            ? "border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium shadow-xs"
                            : "border border-transparent text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Cards</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Quiet friend-group filter pills (only shown once groups exist) */}
                {circleGroups.groups.length > 0 && (
                  <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCircleGroupFilter("all");
                        sfx.tick(480);
                      }}
                      className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 sm:py-1 text-xs transition cursor-pointer ${
                        circleGroupFilter === "all"
                          ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium"
                          : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]"
                      }`}
                    >
                      All ({supportCircle.length})
                    </button>

                    {circleGroups.groups.map((grp) => {
                      const active =
                        circleGroupFilter.toLowerCase() === grp.label.toLowerCase();
                      return (
                        <button
                          key={grp.label}
                          type="button"
                          onClick={() => {
                            setCircleGroupFilter(active ? "all" : grp.label);
                            sfx.tick(500);
                          }}
                          className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 sm:py-1 text-xs transition cursor-pointer ${
                            active
                              ? getCircleTagTone(grp.label) + " font-medium"
                              : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]"
                          }`}
                        >
                          <span>{grp.label}</span>
                          <span className="opacity-65">{grp.count}</span>
                        </button>
                      );
                    })}

                    {circleGroups.untaggedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCircleGroupFilter(
                            circleGroupFilter === "__untagged__" ? "all" : "__untagged__"
                          );
                          sfx.tick(480);
                        }}
                        className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 sm:py-1 text-xs transition cursor-pointer ${
                          circleGroupFilter === "__untagged__"
                            ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium"
                            : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-500 hover:text-zinc-200"
                        }`}
                      >
                        Ungrouped ({circleGroups.untaggedCount})
                      </button>
                    )}
                  </div>
                )}

                {filteredSupportCircle.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] p-6 text-center space-y-2.5">
                    <p className="text-sm text-zinc-400">
                      No one matches your current filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCircleQuery("");
                        setCircleGroupFilter("all");
                        sfx.tick(460);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.08] px-3.5 py-1.5 text-xs text-zinc-200 transition cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : circleViewMode === "table" ? (
                  /* ==================== CALM TABLE / COMPACT LIST VIEW ==================== */
                  <div className="mirror-card rounded-2xl overflow-hidden">
                    {/* Desktop / Tablet Column Headers */}
                    <div className="hidden sm:grid sm:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,1.25fr)_auto] items-center gap-3 px-4 py-2.5 border-b border-[var(--border-subtle)] bg-white/[0.018] text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                      <button
                        type="button"
                        onClick={() =>
                          updateCircleSort(
                            circleSort === "name_asc" ? "name_desc" : "name_asc"
                          )
                        }
                        className="inline-flex items-center gap-1 text-left uppercase tracking-[0.12em] hover:text-zinc-200 transition cursor-pointer w-fit"
                      >
                        <span>Person</span>
                        {circleSort === "name_asc" && <ArrowUp className="h-3 w-3 text-emerald-300/80" />}
                        {circleSort === "name_desc" && <ArrowDown className="h-3 w-3 text-emerald-300/80" />}
                      </button>

                      <span>Groups</span>

                      <span className="hidden lg:block">Note</span>

                      <div className="flex items-center justify-start sm:min-w-[205px]">
                        <button
                          type="button"
                          onClick={() =>
                            updateCircleSort(
                              circleSort === "longest_ago" ? "recent_checkin" : "longest_ago"
                            )
                          }
                          className="inline-flex items-center gap-1 uppercase tracking-[0.12em] hover:text-zinc-200 transition cursor-pointer"
                        >
                          <span>Last catch-up</span>
                          {circleSort === "longest_ago" && (
                            <ArrowUp className="h-3 w-3 text-amber-200/85" />
                          )}
                          {circleSort === "recent_checkin" && (
                            <ArrowDown className="h-3 w-3 text-emerald-300/80" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-[var(--border-subtle)]">
                      {filteredSupportCircle.map((conn) => {
                        const isPickerOpen = datePickerConnId === conn.id;
                        const currentDateVal = toLocalDateInputValue(conn.lastReachedOutAt);
                        const todayDateVal = toLocalDateInputValue(new Date().toISOString());
                        const freshness = describeConnectionFreshness(conn.lastReachedOutAt);
                        const visibleTags = (conn.tags || []).slice(0, 2);
                        const extraTagCount = Math.max(0, (conn.tags || []).length - 2);
                        const noteExcerpt = conn.notes.trim() || conn.cadence.trim();

                        return (
                          <div
                            key={conn.id}
                            className="group transition-colors hover:bg-white/[0.025]"
                          >
                            {/* Mobile compact 2-line row (< sm) */}
                            <div className="sm:hidden px-3.5 py-3 space-y-1.5 active:bg-white/[0.03] transition-colors">
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    sfx.tick(520);
                                    setDetailConnId(conn.id);
                                  }}
                                  className="flex items-center gap-1.5 min-w-0 text-left flex-1 py-0.5 cursor-pointer focus:outline-none"
                                >
                                  {conn.pinned && (
                                    <Pin className="h-3 w-3 shrink-0 text-amber-200/85" />
                                  )}
                                  <span className="font-serif-soft text-[1.06rem] text-zinc-50 truncate">
                                    {conn.name}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    sfx.tick(500);
                                    setDatePickerConnId((curr) =>
                                      curr === conn.id ? null : conn.id
                                    );
                                  }}
                                  aria-expanded={isPickerOpen}
                                  title={freshness.tooltip}
                                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] transition cursor-pointer ${
                                    isPickerOpen
                                      ? "border-emerald-400/40 bg-emerald-500/16 text-emerald-100"
                                      : freshness.tone === "stale"
                                        ? "border-amber-400/25 bg-amber-500/[0.06] text-amber-200/90"
                                        : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300"
                                  }`}
                                >
                                  <Calendar className="h-3 w-3 opacity-75" />
                                  <span>
                                    {freshness.tone === "unset"
                                      ? "Log"
                                      : freshness.shortLabel}
                                  </span>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  sfx.tick(520);
                                  setDetailConnId(conn.id);
                                }}
                                className="flex flex-wrap items-center gap-1.5 w-full text-left cursor-pointer focus:outline-none"
                              >
                                {conn.role && (
                                  <span className="text-xs text-zinc-400 truncate max-w-[160px]">
                                    {conn.role}
                                  </span>
                                )}
                                {visibleTags.map((tag) => (
                                  <span
                                    key={tag}
                                    className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[10px] leading-4 ${getCircleTagTone(
                                      tag
                                    )}`}
                                  >
                                    {tag}
                                  </span>
                                ))}
                                {extraTagCount > 0 && (
                                  <span className="text-[10px] text-zinc-500">
                                    +{extraTagCount}
                                  </span>
                                )}
                                {!conn.role && visibleTags.length === 0 && noteExcerpt && (
                                  <span className="text-xs text-zinc-500 truncate">
                                    {noteExcerpt}
                                  </span>
                                )}
                              </button>
                            </div>

                            {/* Desktop / Tablet breathable table row (sm+) */}
                            <div className="hidden sm:grid sm:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,1.25fr)_auto] items-center gap-3 px-4 py-2.5">
                              {/* Col 1: Person + Role */}
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.tick(520);
                                  setDetailConnId(conn.id);
                                }}
                                className="min-w-0 text-left cursor-pointer focus:outline-none py-0.5"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {conn.pinned && (
                                    <Pin
                                      aria-label="Pinned"
                                      className="h-3 w-3 shrink-0 text-amber-200/85"
                                    />
                                  )}
                                  <span className="font-serif-soft text-[1.04rem] text-zinc-50 group-hover:text-white truncate transition-colors">
                                    {conn.name}
                                  </span>
                                </div>
                                {conn.role && (
                                  <div className="text-xs text-zinc-400 truncate">
                                    {conn.role}
                                  </div>
                                )}
                              </button>

                              {/* Col 2: Group tags */}
                              <div className="flex flex-wrap items-center gap-1 min-w-0">
                                {visibleTags.length > 0 ? (
                                  <>
                                    {visibleTags.map((tag) => (
                                      <button
                                        key={tag}
                                        type="button"
                                        onClick={() => {
                                          setCircleGroupFilter((curr) =>
                                            curr.toLowerCase() === tag.toLowerCase()
                                              ? "all"
                                              : tag
                                          );
                                          sfx.tick(500);
                                        }}
                                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] truncate max-w-[118px] transition cursor-pointer ${getCircleTagTone(
                                          tag
                                        )}`}
                                      >
                                        <span className="truncate">{tag}</span>
                                      </button>
                                    ))}
                                    {extraTagCount > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          sfx.tick(500);
                                          setDetailConnId(conn.id);
                                        }}
                                        className="rounded-full border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                                      >
                                        +{extraTagCount}
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-xs text-zinc-600">-</span>
                                )}
                              </div>

                              {/* Col 3: Single-line Note / Rhythm excerpt (lg+) */}
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.tick(520);
                                  setDetailConnId(conn.id);
                                }}
                                className="hidden lg:block min-w-0 text-left cursor-pointer focus:outline-none"
                              >
                                {noteExcerpt ? (
                                  <span className="block text-xs text-zinc-400 group-hover:text-zinc-300 truncate transition-colors">
                                    {noteExcerpt}
                                  </span>
                                ) : (
                                  <span className="text-xs text-zinc-600">-</span>
                                )}
                              </button>

                              {/* Col 4: Last catch-up pill + quiet hover actions */}
                              <div className="flex items-center justify-between gap-2 sm:min-w-[205px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    sfx.tick(500);
                                    setDatePickerConnId((curr) =>
                                      curr === conn.id ? null : conn.id
                                    );
                                  }}
                                  aria-expanded={isPickerOpen}
                                  title={freshness.tooltip}
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs whitespace-nowrap transition cursor-pointer ${
                                    isPickerOpen
                                      ? "border-emerald-400/40 bg-emerald-500/16 text-emerald-100"
                                      : freshness.tone === "stale"
                                        ? "border-amber-400/25 bg-amber-500/[0.06] text-amber-200/90 hover:bg-amber-500/12"
                                        : "border-[var(--border-subtle)] bg-white/[0.025] hover:border-[var(--border-strong)] text-zinc-300 hover:text-zinc-100"
                                  }`}
                                >
                                  <Calendar className="h-3 w-3 opacity-80" />
                                  <span>
                                    {freshness.tone === "unset"
                                      ? "Log catch-up"
                                      : freshness.shortLabel}
                                  </span>
                                </button>

                                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    onClick={() => void handleTogglePinConnection(conn)}
                                    aria-label={
                                      conn.pinned
                                        ? `Unpin ${conn.name}`
                                        : `Pin ${conn.name} to top`
                                    }
                                    title={conn.pinned ? "Unpin" : "Pin to top"}
                                    className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                                      conn.pinned
                                        ? "text-amber-200 bg-amber-500/12"
                                        : "text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06]"
                                    }`}
                                  >
                                    <Pin className="h-3.5 w-3.5" />
                                  </button>

                                  {conn.url && (
                                    <a
                                      href={conn.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`Open link for ${conn.name}`}
                                      title="Open link"
                                      className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition"
                                    >
                                      <ArrowUpRight className="h-3.5 w-3.5" />
                                    </a>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => openEditConnection(conn)}
                                    aria-label={`Edit ${conn.name}`}
                                    title="Edit"
                                    className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Inline Quick-Log Catch-Up Drawer */}
                            <AnimatePresence initial={false}>
                              {isPickerOpen && (
                                <motion.div
                                  key={`table-last-connected-${conn.id}`}
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.22, ease: EASE_PEACE }}
                                  className="overflow-hidden"
                                >
                                  <div className="mx-3.5 sm:mx-4 mb-3 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] p-3 flex flex-wrap items-center justify-between gap-2.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {[
                                        { label: "Today", days: 0 },
                                        { label: "Yesterday", days: 1 },
                                        { label: "1 week ago", days: 7 },
                                        { label: "1 month ago", days: 30 },
                                      ].map((preset) => (
                                        <button
                                          key={preset.label}
                                          type="button"
                                          onClick={() =>
                                            void handleSetLastConnected(
                                              conn,
                                              localOffsetDaysToIso(preset.days),
                                              `Logged ${preset.label.toLowerCase()} with ${conn.name}`
                                            )
                                          }
                                          className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:border-emerald-400/35 hover:bg-emerald-500/12 px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs sm:text-[11px] text-zinc-200 hover:text-emerald-100 transition cursor-pointer"
                                        >
                                          {preset.label}
                                        </button>
                                      ))}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                                      <label className="inline-flex items-center gap-1.5 text-xs sm:text-[11px] text-zinc-400">
                                        <span>Pick date</span>
                                        <input
                                          type="date"
                                          max={todayDateVal}
                                          value={currentDateVal}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            if (!val) return;
                                            const iso = new Date(`${val}T12:00:00`).toISOString();
                                            void handleSetLastConnected(conn, iso);
                                          }}
                                          className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.04] px-2.5 py-1.5 sm:py-1 text-xs text-zinc-100 focus:border-[var(--border-strong)] focus:outline-none"
                                        />
                                      </label>

                                      {conn.lastReachedOutAt && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleSetLastConnected(conn, null)
                                          }
                                          className="rounded-full border border-transparent hover:border-rose-400/25 hover:bg-rose-500/10 px-2.5 py-1.5 sm:py-1 text-xs sm:text-[11px] text-zinc-500 hover:text-rose-300 transition cursor-pointer"
                                        >
                                          Clear
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setDatePickerConnId(null)}
                                        className="rounded-full border border-[var(--border-subtle)] bg-white/[0.04] hover:bg-white/[0.09] px-3 py-1.5 sm:py-1 text-xs sm:text-[11px] text-zinc-200 hover:text-zinc-50 transition cursor-pointer"
                                      >
                                        Done
                                      </button>
                                    </div>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* ==================== COMPACT 3-COLUMN CARDS VIEW ==================== */
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredSupportCircle.map((conn) => {
                      const isPickerOpen = datePickerConnId === conn.id;
                      const currentDateVal = toLocalDateInputValue(conn.lastReachedOutAt);
                      const todayDateVal = toLocalDateInputValue(new Date().toISOString());
                      const freshness = describeConnectionFreshness(conn.lastReachedOutAt);
                      const visibleTags = (conn.tags || []).slice(0, 2);
                      const extraTagCount = Math.max(0, (conn.tags || []).length - 2);

                      return (
                        <div
                          key={conn.id}
                          className="group relative mirror-card rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] transition-colors"
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.tick(520);
                                  setDetailConnId(conn.id);
                                }}
                                className="space-y-0.5 min-w-0 text-left flex-1 cursor-pointer focus:outline-none"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {conn.pinned && (
                                    <Pin
                                      aria-label="Pinned"
                                      className="h-3 w-3 shrink-0 text-amber-200/85"
                                    />
                                  )}
                                  <h3 className="font-serif-soft text-lg text-zinc-50 group-hover:text-white truncate transition-colors leading-snug">
                                    {conn.name}
                                  </h3>
                                </div>
                                {(conn.role || conn.cadence) && (
                                  <div className="text-xs text-zinc-400 truncate">
                                    {[conn.role, conn.cadence].filter(Boolean).join(" · ")}
                                  </div>
                                )}
                              </button>

                              <div className="flex items-center gap-0.5 shrink-0 sm:absolute sm:top-3 sm:right-3 sm:rounded-full sm:bg-[var(--bg-card-solid)]/90 sm:backdrop-blur-sm sm:px-0.5 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={() => void handleTogglePinConnection(conn)}
                                  aria-label={
                                    conn.pinned
                                      ? `Unpin ${conn.name}`
                                      : `Pin ${conn.name} to top`
                                  }
                                  title={conn.pinned ? "Unpin" : "Pin to top"}
                                  className={`flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-full transition cursor-pointer ${
                                    conn.pinned
                                      ? "text-amber-200 bg-amber-500/12"
                                      : "text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06]"
                                  }`}
                                >
                                  <Pin className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditConnection(conn)}
                                  aria-label={`Edit ${conn.name}`}
                                  className="flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteConnection(conn)}
                                  aria-label={`Remove ${conn.name}`}
                                  className="flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-full text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {visibleTags.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                {visibleTags.map((tag) => (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() => {
                                      setCircleGroupFilter((curr) =>
                                        curr.toLowerCase() === tag.toLowerCase() ? "all" : tag
                                      );
                                      sfx.tick(500);
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] transition cursor-pointer ${getCircleTagTone(
                                      tag
                                    )}`}
                                  >
                                    <span>{tag}</span>
                                  </button>
                                ))}
                                {extraTagCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sfx.tick(500);
                                      setDetailConnId(conn.id);
                                    }}
                                    className="rounded-full border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                                  >
                                    +{extraTagCount}
                                  </button>
                                )}
                              </div>
                            )}

                            {conn.notes && (
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.tick(520);
                                  setDetailConnId(conn.id);
                                }}
                                className="block w-full text-left cursor-pointer focus:outline-none"
                              >
                                <p className="text-xs text-zinc-300/90 leading-relaxed line-clamp-2">
                                  {conn.notes}
                                </p>
                              </button>
                            )}
                          </div>

                          <div className="space-y-2.5 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.tick(500);
                                  setDatePickerConnId((curr) =>
                                    curr === conn.id ? null : conn.id
                                  );
                                }}
                                aria-expanded={isPickerOpen}
                                title={freshness.tooltip}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition cursor-pointer ${
                                  isPickerOpen
                                    ? "border-emerald-400/40 bg-emerald-500/16 text-emerald-100"
                                    : freshness.tone === "stale"
                                      ? "border-amber-400/25 bg-amber-500/[0.06] text-amber-200/90 hover:bg-amber-500/12"
                                      : "border-[var(--border-subtle)] bg-white/[0.025] hover:border-[var(--border-strong)] text-zinc-300 hover:text-zinc-100"
                                }`}
                              >
                                <Calendar className="h-3 w-3 opacity-80" />
                                <span>
                                  {freshness.tone === "unset"
                                    ? "Log catch-up"
                                    : freshness.shortLabel}
                                </span>
                              </button>

                              {conn.url && (
                                <a
                                  href={conn.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Open link for ${conn.name}`}
                                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-[11px] text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.05] transition"
                                >
                                  Open <ArrowUpRight className="h-3 w-3" />
                                </a>
                              )}
                            </div>

                            <AnimatePresence initial={false}>
                              {isPickerOpen && (
                                <motion.div
                                  key={`last-connected-${conn.id}`}
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.22, ease: EASE_PEACE }}
                                  className="overflow-hidden"
                                >
                                  <div className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.025] p-2.5 space-y-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {[
                                        { label: "Today", days: 0 },
                                        { label: "Yesterday", days: 1 },
                                        { label: "1 week ago", days: 7 },
                                        { label: "1 month ago", days: 30 },
                                      ].map((preset) => (
                                        <button
                                          key={preset.label}
                                          type="button"
                                          onClick={() =>
                                            void handleSetLastConnected(
                                              conn,
                                              localOffsetDaysToIso(preset.days),
                                              `Logged ${preset.label.toLowerCase()} with ${conn.name}`
                                            )
                                          }
                                          className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:border-emerald-400/35 hover:bg-emerald-500/12 px-2.5 py-1.5 sm:py-1 text-xs sm:text-[11px] text-zinc-200 hover:text-emerald-100 transition cursor-pointer"
                                        >
                                          {preset.label}
                                        </button>
                                      ))}
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-[var(--border-subtle)]/70">
                                      <input
                                        type="date"
                                        aria-label={`Pick last connected date for ${conn.name}`}
                                        max={todayDateVal}
                                        value={currentDateVal}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          if (!val) return;
                                          const iso = new Date(`${val}T12:00:00`).toISOString();
                                          void handleSetLastConnected(conn, iso);
                                        }}
                                        className="rounded-lg border border-[var(--border-subtle)] bg-white/[0.04] px-2 py-1 text-xs sm:text-[11px] text-zinc-100 focus:border-[var(--border-strong)] focus:outline-none"
                                      />

                                      <div className="flex items-center gap-1.5 ml-auto">
                                        {conn.lastReachedOutAt && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleSetLastConnected(conn, null)
                                            }
                                            className="rounded-full px-2.5 py-1 text-xs sm:text-[11px] text-zinc-500 hover:text-rose-300 transition cursor-pointer"
                                          >
                                            Clear
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => setDatePickerConnId(null)}
                                          className="rounded-full border border-[var(--border-subtle)] bg-white/[0.04] hover:bg-white/[0.09] px-3 py-1 text-xs sm:text-[11px] text-zinc-200 hover:text-zinc-50 transition cursor-pointer"
                                        >
                                          Done
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}

        {/* ==================== 3. LIBRARY & BOOKMARKS ==================== */}
        {tab === "library" && (
          <motion.div
            key="tab-library"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={TRANSITION_TAB}
            className="space-y-5 sm:space-y-7"
          >
            <header className="flex items-center sm:items-end justify-between gap-3 sm:gap-4 sm:border-b sm:border-[var(--border-subtle)] sm:pb-6">
              <div className="space-y-1 min-w-0">
                <span className="sm:hidden text-xs text-zinc-400">
                  {bookmarks.length > 0
                    ? `${bookmarks.length} saved ${bookmarks.length === 1 ? "resource" : "resources"}`
                    : "Books, videos & articles"}
                </span>
                <h1 className="hidden sm:block font-serif-soft text-3xl text-zinc-50 leading-tight">
                  Library
                </h1>
                <p className="hidden sm:block text-sm text-zinc-400 leading-relaxed max-w-xl">
                  Bookmark books, articles, videos, and podcasts that help you stay grounded.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (bmComposerOpen) resetBmComposer();
                  else {
                    sfx.tick(540);
                    setBmComposerOpen(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-2 sm:px-5 sm:py-2.5 text-xs sm:text-sm font-medium transition cursor-pointer shrink-0"
              >
                <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="sm:hidden">Add</span>
                <span className="hidden sm:inline">Add bookmark</span>
              </button>
            </header>

            {/* Inline Add / Edit Bookmark Composer */}
            <AnimatePresence>
              {bmComposerOpen && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.34, ease: EASE_PEACE }}
                  onSubmit={handleSaveBookmark}
                  onKeyDown={handleFormModEnter}
                  className="overflow-hidden"
                >
                  <div className="mirror-card rounded-3xl p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="font-serif-soft text-lg text-zinc-100">
                        {editingBmId ? "Edit bookmark" : "Save a resource"}
                      </span>
                      <button
                        type="button"
                        onClick={resetBmComposer}
                        className="rounded-full p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
                        aria-label="Close form"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Kind Picker */}
                    <div className="flex flex-wrap gap-2">
                      {(["book", "article", "video", "podcast"] as const).map((k) => {
                        const meta = BOOKMARK_KIND_META[k];
                        const Icon = meta.icon;
                        const active = bmKind === k;
                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => {
                              setBmKind(k);
                              sfx.tick(500);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs sm:text-sm transition cursor-pointer ${
                              active
                                ? meta.tone
                                : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-100"
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">Title</span>
                        <input
                          type="text"
                          required
                          autoFocus
                          value={bmTitle}
                          onChange={(e) => setBmTitle(e.target.value)}
                          placeholder="e.g., No Bad Parts"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>

                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-400">Author or creator (optional)</span>
                        <input
                          type="text"
                          value={bmAuthor}
                          onChange={(e) => setBmAuthor(e.target.value)}
                          placeholder="e.g., Richard Schwartz"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>
                    </div>

                    <label className="space-y-1.5 block">
                      <span className="text-xs text-zinc-400">Link (optional)</span>
                      <input
                        type="text"
                        value={bmUrl}
                        onChange={(e) => setBmUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                      />
                    </label>

                    <label className="space-y-1.5 block">
                      <span className="text-xs text-zinc-400">
                        Why you saved it or key takeaway (optional)
                      </span>
                      <textarea
                        rows={2}
                        value={bmNote}
                        onChange={(e) => setBmNote(e.target.value)}
                        placeholder="A quote, chapter, or insight you want to remember..."
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 leading-relaxed focus:border-[var(--border-strong)] focus:outline-none resize-y"
                      />
                    </label>

                    <div className="flex items-center justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={resetBmComposer}
                        className="rounded-full px-4 py-2 text-sm text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!bmTitle.trim() || savingBm}
                        className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-2.5 text-sm font-medium transition cursor-pointer disabled:opacity-40"
                      >
                        {editingBmId ? "Save changes" : "Save bookmark"}
                      </button>
                    </div>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Filter Pills + Search + Cards/List Toggle (once 2+ bookmarks exist) */}
            {bookmarks.length >= 2 && (() => {
              const presentKinds = (["book", "article", "video", "podcast"] as const).filter(
                (k) => bookmarks.some((b) => b.kind === k)
              );
              return (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                  {presentKinds.length >= 2 ? (
                    <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap items-center gap-1.5">
                      {(["all", ...presentKinds] as const).map((k) => {
                        const active = bmFilter === k;
                        const label = k === "all" ? `All (${bookmarks.length})` : BOOKMARK_KIND_META[k].plural;
                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => {
                              setBmFilter(k);
                              sfx.tick(500);
                            }}
                            className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs transition cursor-pointer ${
                              active
                                ? "border-zinc-100 bg-zinc-100 text-zinc-950 font-medium"
                                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="hidden sm:block" />
                  )}

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-52">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                      <input
                        type="text"
                        value={bmQuery}
                        onChange={(e) => setBmQuery(e.target.value)}
                        placeholder="Filter library..."
                        className="w-full rounded-full border border-[var(--border-subtle)] bg-white/[0.025] pl-9 pr-4 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                      />
                    </div>

                    <div
                      role="group"
                      aria-label="Library layout"
                      className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5 shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => updateBmViewMode("cards")}
                        aria-label="Card view"
                        aria-pressed={bmViewMode === "cards"}
                        title="Card view"
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 sm:py-1 text-xs transition cursor-pointer ${
                          bmViewMode === "cards"
                            ? "border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium shadow-xs"
                            : "border border-transparent text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">Cards</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateBmViewMode("list")}
                        aria-label="List view"
                        aria-pressed={bmViewMode === "list"}
                        title="List view"
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 sm:py-1 text-xs transition cursor-pointer ${
                          bmViewMode === "list"
                            ? "border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium shadow-xs"
                            : "border border-transparent text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <LayoutList className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">List</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Bookmark Cards OR Compact Shelf List */}
            {filteredBookmarks.length === 0 ? (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.015] p-5 sm:p-8 text-center space-y-2">
                <p className="font-serif-soft text-xl text-zinc-100">
                  {bookmarks.length === 0
                    ? "Your reading & media shelf is open"
                    : "No bookmarks match that filter"}
                </p>
                <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                  {bookmarks.length === 0
                    ? "Save articles, books, talks, or videos that resonate with you - or pick a few from the curated shelf below."
                    : "Try clearing the filter or search term."}
                </p>
                {bookmarks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.tick(480);
                      setBmFilter("all");
                      setBmQuery("");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.06] transition cursor-pointer mt-1"
                  >
                    Clear filter
                  </button>
                )}
              </div>
            ) : bmViewMode === "cards" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredBookmarks.map((b) => {
                  const kindMeta = BOOKMARK_KIND_META[b.kind];
                  const KindIcon = kindMeta.icon;
                  const statusMeta = STATUS_META[b.status];
                  return (
                    <div
                      key={b.id}
                      className="group mirror-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${kindMeta.tone}`}
                          >
                            <KindIcon className="h-3.5 w-3.5" />
                            {kindMeta.label}
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleTogglePinBookmark(b)}
                              aria-label={b.pinned ? "Unpin bookmark" : "Pin bookmark"}
                              className={`flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-full transition cursor-pointer ${
                                b.pinned
                                  ? "text-amber-300 bg-amber-500/12"
                                  : "text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                              }`}
                            >
                              <Pin className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditBookmark(b)}
                              aria-label={`Edit ${b.title}`}
                              className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteBookmark(b)}
                              aria-label={`Remove ${b.title}`}
                              className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-full text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <h3 className="font-serif-soft text-lg sm:text-xl text-zinc-50 leading-snug">
                            {b.title}
                          </h3>
                          {b.author && (
                            <div className="text-xs text-zinc-400">{b.author}</div>
                          )}
                        </div>

                        {b.note && (
                          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                            {b.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
                        <button
                          type="button"
                          onClick={() => void handleCycleBookmarkStatus(b)}
                          title="Tap to update reading status"
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 transition cursor-pointer ${statusMeta.pillClass}`}
                        >
                          {b.status === "finished" && <Check className="h-3 w-3" />}
                          {statusMeta.label}
                        </button>

                        {b.url && (
                          <a
                            href={b.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-zinc-300 hover:text-zinc-50 transition"
                          >
                            Open <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mirror-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                {filteredBookmarks.map((b) => {
                  const kindMeta = BOOKMARK_KIND_META[b.kind];
                  const KindIcon = kindMeta.icon;
                  const statusMeta = STATUS_META[b.status];
                  return (
                    <div
                      key={b.id}
                      className="group px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          title={kindMeta.label}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${kindMeta.tone}`}
                        >
                          <KindIcon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {b.pinned && (
                              <Pin className="h-3 w-3 shrink-0 text-amber-300" />
                            )}
                            <h3 className="font-serif-soft text-[0.98rem] sm:text-base text-zinc-50 truncate">
                              {b.title}
                            </h3>
                          </div>
                          {(b.author || b.note) && (
                            <p className="text-xs text-zinc-400 truncate">
                              {[b.author, b.note].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCycleBookmarkStatus(b)}
                          title="Tap to update reading status"
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] whitespace-nowrap transition cursor-pointer ${statusMeta.pillClass}`}
                        >
                          {b.status === "finished" && <Check className="h-3 w-3" />}
                          {statusMeta.label}
                        </button>

                        {b.url && (
                          <a
                            href={b.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${b.title}`}
                            title="Open link"
                            className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.06] transition"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        )}

                        <div className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => void handleTogglePinBookmark(b)}
                            aria-label={b.pinned ? "Unpin bookmark" : "Pin bookmark"}
                            className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                              b.pinned
                                ? "text-amber-300 bg-amber-500/12"
                                : "text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06]"
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditBookmark(b)}
                            aria-label={`Edit ${b.title}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteBookmark(b)}
                            aria-label={`Remove ${b.title}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Tucked-Away Curated Starter Shelf */}
            <section className="border-t border-[var(--border-subtle)] pt-6 space-y-4">
              <button
                type="button"
                onClick={() => {
                  setShowStarterShelf((v) => !v);
                  sfx.tick(500);
                }}
                className="flex w-full items-center justify-between gap-3 text-left group cursor-pointer"
              >
                <div className="space-y-0.5">
                  <div className="inline-flex items-center gap-2 font-serif-soft text-xl text-zinc-100 group-hover:text-zinc-50 transition">
                    <Sparkles className="h-4 w-4 text-emerald-300/85" />
                    Curated Starter Shelf
                  </div>
                  <p className="text-sm text-zinc-400">
                    Well-loved books, talks, and podcasts on attachment, repair, and self-compassion.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm text-zinc-400 group-hover:text-zinc-100 transition shrink-0">
                  <span>{showStarterShelf ? "Hide" : "Browse"}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-300 ${
                      showStarterShelf ? "rotate-180" : "rotate-0"
                    }`}
                  />
                </span>
              </button>

              <AnimatePresence initial={false}>
                {showStarterShelf && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.36, ease: EASE_PEACE }}
                    className="overflow-hidden pt-2"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {STARTER_BOOKMARKS.map((item) => {
                        const kindMeta = BOOKMARK_KIND_META[item.kind];
                        const KindIcon = kindMeta.icon;
                        const alreadySaved = savedTitlesLower.has(
                          item.title.trim().toLowerCase()
                        );
                        return (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-5 flex flex-col justify-between gap-4"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${kindMeta.tone}`}
                                >
                                  <KindIcon className="h-3 w-3" />
                                  {kindMeta.label}
                                </span>
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1 transition"
                                >
                                  Preview <ArrowUpRight className="h-3 w-3" />
                                </a>
                              </div>
                              <div>
                                <div className="font-serif-soft text-lg text-zinc-100">
                                  {item.title}
                                </div>
                                <div className="text-xs text-zinc-500">{item.author}</div>
                              </div>
                              <p className="text-sm text-zinc-400 leading-relaxed">
                                {item.note}
                              </p>
                            </div>

                            <div>
                              <button
                                type="button"
                                disabled={alreadySaved}
                                onClick={() => void handleSaveStarter(item)}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                                  alreadySaved
                                    ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200 cursor-default"
                                    : "border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.1] text-zinc-200 cursor-pointer"
                                }`}
                              >
                                {alreadySaved ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" /> Saved
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3.5 w-3.5" /> Save to library
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== SUPPORT CIRCLE MEMBER DETAIL MODAL ==================== */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {detailConn && (
              <motion.div
                key="circle-detail-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: EASE_PEACE }}
                onClick={() => setDetailConnId(null)}
                className="fixed inset-0 z-[135] flex items-end sm:items-center justify-center p-3 sm:p-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] bg-black/65 backdrop-blur-sm"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label={detailConn.name}
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.98 }}
                  transition={{ duration: 0.28, ease: EASE_PEACE }}
                  onClick={(e) => e.stopPropagation()}
                  className="mirror-card w-full max-w-lg max-h-[84dvh] overflow-y-auto rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-7 space-y-5 shadow-2xl"
                >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2 min-w-0">
                  <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-tight">
                    {detailConn.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    {detailConn.role && (
                      <span className="rounded-full border border-amber-400/25 bg-amber-500/10 px-2.5 py-0.5 text-amber-200">
                        {detailConn.role}
                      </span>
                    )}
                    {detailConn.cadence && <span>{detailConn.cadence}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleTogglePinConnection(detailConn)}
                    aria-label={
                      detailConn.pinned
                        ? `Unpin ${detailConn.name}`
                        : `Pin ${detailConn.name} to top`
                    }
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition cursor-pointer ${
                      detailConn.pinned
                        ? "border-amber-400/35 bg-amber-500/14 text-amber-200"
                        : "border-[var(--border-subtle)] bg-white/[0.03] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07]"
                    }`}
                  >
                    <Pin className="h-3 w-3" />
                    <span>{detailConn.pinned ? "Pinned" : "Pin"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDetailConnId(null)}
                    aria-label="Close detail view"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Friend-group tags */}
              {detailConn.tags && detailConn.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {detailConn.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setCircleGroupFilter(tag);
                        setDetailConnId(null);
                        sfx.tick(500);
                      }}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition cursor-pointer ${getCircleTagTone(
                        tag
                      )}`}
                    >
                      <Tag className="h-3 w-3 opacity-75" />
                      <span>{tag}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Full Notes / Description */}
              {detailConn.notes ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 sm:p-5">
                  <p className="text-sm sm:text-[15px] text-zinc-200 leading-relaxed whitespace-pre-wrap">
                    {detailConn.notes}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-zinc-500 italic">
                  No notes added yet.
                </p>
              )}

              {detailConn.url && (
                <div>
                  <a
                    href={detailConn.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.07] px-3.5 py-1.5 text-xs text-zinc-200 transition"
                  >
                    <span>Open link</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}

              {/* Connection Recency + Quick Set Controls */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Last connected
                  </span>
                  <ConnectionRecencyLabel iso={detailConn.lastReachedOutAt} />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: "Today", days: 0 },
                    { label: "Yesterday", days: 1 },
                    { label: "1 week ago", days: 7 },
                    { label: "1 month ago", days: 30 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        void handleSetLastConnected(
                          detailConn,
                          localOffsetDaysToIso(preset.days),
                          `Logged ${preset.label.toLowerCase()} with ${detailConn.name}`
                        )
                      }
                      className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:border-emerald-400/35 hover:bg-emerald-500/12 px-2.5 py-1 text-xs text-zinc-200 hover:text-emerald-100 transition cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/70">
                  <label className="inline-flex items-center gap-2 text-xs text-zinc-400">
                    <span>Pick date</span>
                    <input
                      type="date"
                      max={toLocalDateInputValue(new Date().toISOString())}
                      value={toLocalDateInputValue(detailConn.lastReachedOutAt)}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        const iso = new Date(`${val}T12:00:00`).toISOString();
                        void handleSetLastConnected(detailConn, iso);
                      }}
                      className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-100 focus:border-[var(--border-strong)] focus:outline-none"
                    />
                  </label>

                  {detailConn.lastReachedOutAt && (
                    <button
                      type="button"
                      onClick={() => void handleSetLastConnected(detailConn, null)}
                      className="text-xs text-zinc-500 hover:text-rose-300 transition cursor-pointer"
                    >
                      Clear date
                    </button>
                  )}
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => void handleDeleteConnection(detailConn)}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditConnection(detailConn)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit details</span>
                </button>
              </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </motion.div>
  );
}
