"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Headphones,
  HeartHandshake,
  HelpCircle,
  Pencil,
  Phone,
  Pin,
  PlayCircle,
  Plus,
  Search,
  Sparkles,
  Stethoscope,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  EASE_PEACE,
  SPRING_PILL,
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

const CARE_ROLE_PRESETS = [
  "Therapist",
  "Couples therapist",
  "Coach",
  "Psychiatrist",
  "Counselor",
];

function formatRelativeTouch(iso: string | null): string {
  if (!iso) return "";
  try {
    const then = new Date(iso);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
    const diffDays = Math.round((startToday - startThen) / 86_400_000);
    if (diffDays === 0) return "Reached out today";
    if (diffDays === 1) return "Reached out yesterday";
    if (diffDays <= 14) return `Reached out ${diffDays} days ago`;
    return `Reached out ${then.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  } catch {
    return "";
  }
}

export function ConnectionsView() {
  const webMode = isWebMode();

  const [tab, setTab] = useState<ConnectionsTab>("care");
  const [loading, setLoading] = useState(true);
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
  const [savingConn, setSavingConn] = useState(false);

  // Inline "Bring to next session" drafts keyed by connection ID
  const [sessionDrafts, setSessionDrafts] = useState<Record<string, string>>({});
  const [copyingBriefId, setCopyingBriefId] = useState<string | null>(null);

  // Collapsible Find a Therapist & Consult Questions
  const [showDirectory, setShowDirectory] = useState(false);
  const [showConsultGuide, setShowConsultGuide] = useState(false);

  // Bookmark composer & filter state
  const [bmFilter, setBmFilter] = useState<ResourceBookmarkKind | "all">("all");
  const [bmQuery, setBmQuery] = useState("");
  const [bmComposerOpen, setBmComposerOpen] = useState(false);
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
    setComposerGroup(group);
  };

  const openEditConnection = (c: CareConnectionRecord) => {
    sfx.tick(520);
    setEditingConnId(c.id);
    setComposerGroup(c.groupType);
    setConnName(c.name);
    setConnRole(c.role);
    setConnCadence(c.cadence);
    setConnContact(c.contactNote);
    setConnUrl(c.url);
    setConnNotes(c.notes);
    setConnNextNotes(c.nextSessionNotes);
  };

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerGroup || !connName.trim() || savingConn) return;
    setSavingConn(true);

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
  };

  const handleTouchReachedOut = async (conn: CareConnectionRecord) => {
    sfx.chime();
    if (webMode) {
      setConnections(webUpdateConnection(conn.id, { touchReachedOut: true }));
    } else {
      const res = await fetch("/api/connections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "connection",
          id: conn.id,
          touchReachedOut: true,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setConnections(d.connections || []);
      }
    }
    showCalmToast({
      message: `Noted reaching out to ${conn.name}`,
      tone: "sage",
    });
  };

  const handleDeleteConnection = async (conn: CareConnectionRecord) => {
    const prev = connections;
    setConnections((list) => list.filter((c) => c.id !== conn.id));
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
      className="max-w-4xl mx-auto space-y-9"
    >
      {/* ==================== HEADER & CALM 3-PILLAR SWITCHER ==================== */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 border-b border-[var(--border-subtle)] pb-6">
        <div className="space-y-2">
          <h1 className="font-serif-soft text-3xl sm:text-4xl text-zinc-50 leading-tight">
            Connections
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-xl">
            Keep your care team, trusted people, and helpful books or videos in one quiet place.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Connections sections"
          className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1 self-start sm:self-auto"
        >
          {(
            [
              {
                id: "care" as const,
                label: "Care & Therapy",
                icon: Stethoscope,
                count: careTeam.length,
              },
              {
                id: "circle" as const,
                label: "Support Circle",
                icon: Users,
                count: supportCircle.length,
              },
              {
                id: "library" as const,
                label: "Library",
                icon: Bookmark,
                count: bookmarks.length,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(item.id);
                  sfx.tick(520);
                }}
                className={`relative shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-2 text-xs sm:text-sm transition-colors cursor-pointer ${
                  active
                    ? "text-zinc-950 font-medium"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="connectionsTabPill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-full bg-zinc-100"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                {item.count > 0 && (
                  <span
                    className={`relative z-10 text-xs tabular-nums ${
                      active ? "text-zinc-600" : "text-zinc-500"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* ==================== TAB CONTENT ==================== */}
      <AnimatePresence mode="wait">
        {/* ==================== 1. CARE & THERAPY ==================== */}
        {tab === "care" && (
          <motion.div
            key="tab-care"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={TRANSITION_TAB}
            className="space-y-8"
          >
            {/* My Care Team Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="font-serif-soft text-2xl text-zinc-100">
                  My Care Team
                </h2>
                <p className="text-sm text-zinc-400">
                  Keep session times, portal links, and notes you want to bring up next.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  composerGroup === "care_team"
                    ? resetConnComposer()
                    : openNewConnection("care_team")
                }
                className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-medium transition cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add therapist or coach
              </button>
            </div>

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
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] px-3.5 py-1.5 text-xs text-zinc-200 transition"
                            >
                              Portal <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopySessionBrief(conn)}
                            disabled={copyingBriefId === conn.id}
                            title="Copy your next-session notes, active patterns, and recent realizations as a clean brief"
                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/18 px-3.5 py-1.5 text-xs font-medium text-emerald-200 transition cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy session brief
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditConnection(conn)}
                            aria-label={`Edit ${conn.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteConnection(conn)}
                            aria-label={`Remove ${conn.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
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
            className="space-y-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="font-serif-soft text-2xl text-zinc-100">
                  Your Support Circle
                </h2>
                <p className="text-sm text-zinc-400">
                  Friends, family, mentors, or support groups you feel safe leaning on.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  composerGroup === "support_circle"
                    ? resetConnComposer()
                    : openNewConnection("support_circle")
                }
                className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-medium transition cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add person or group
              </button>
            </div>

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

                    <label className="space-y-1.5 block">
                      <span className="text-xs text-zinc-400">
                        How they help or what feels grounding together
                      </span>
                      <textarea
                        rows={2}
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
                  Naming 2 or 3 trusted people or a support group makes it much easier to reach out
                  on tender days instead of carrying everything alone.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {supportCircle.map((conn) => {
                  const touchedLabel = formatRelativeTouch(conn.lastReachedOutAt);
                  return (
                    <div
                      key={conn.id}
                      className="mirror-card rounded-3xl p-6 flex flex-col justify-between gap-5"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <h3 className="font-serif-soft text-2xl text-zinc-50 truncate">
                              {conn.name}
                            </h3>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                              {conn.role && (
                                <span className="rounded-full border border-amber-400/25 bg-amber-500/10 px-2.5 py-0.5 text-amber-200">
                                  {conn.role}
                                </span>
                              )}
                              {conn.cadence && <span>{conn.cadence}</span>}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditConnection(conn)}
                              aria-label={`Edit ${conn.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteConnection(conn)}
                              aria-label={`Remove ${conn.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {conn.notes && (
                          <p className="text-sm text-zinc-300 leading-relaxed">
                            {conn.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)] text-xs">
                        <span className="text-zinc-500">
                          {touchedLabel || "Here whenever you want to connect"}
                        </span>

                        <div className="flex items-center gap-2">
                          {conn.url && (
                            <a
                              href={conn.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1 text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.05] transition"
                            >
                              Open <ArrowUpRight className="h-3 w-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleTouchReachedOut(conn)}
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 hover:bg-emerald-500/18 px-3 py-1 text-emerald-200 transition cursor-pointer"
                          >
                            <Check className="h-3 w-3" /> Reached out
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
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
            className="space-y-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="font-serif-soft text-2xl text-zinc-100">
                  Saved Library
                </h2>
                <p className="text-sm text-zinc-400">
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
                className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-medium transition cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add bookmark
              </button>
            </div>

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

            {/* Filter Pills + Search */}
            {bookmarks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["all", "book", "article", "video", "podcast"] as const).map((k) => {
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
                        className={`rounded-full border px-3.5 py-1.5 text-xs transition cursor-pointer ${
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

                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="text"
                    value={bmQuery}
                    onChange={(e) => setBmQuery(e.target.value)}
                    placeholder="Filter library..."
                    className="w-full rounded-full border border-[var(--border-subtle)] bg-white/[0.025] pl-9 pr-4 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Bookmark Cards */}
            {filteredBookmarks.length === 0 ? (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.015] p-8 text-center space-y-2.5">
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
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredBookmarks.map((b) => {
                  const kindMeta = BOOKMARK_KIND_META[b.kind];
                  const KindIcon = kindMeta.icon;
                  const statusMeta = STATUS_META[b.status];
                  return (
                    <div
                      key={b.id}
                      className="mirror-card rounded-3xl p-6 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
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

                        <div className="space-y-1">
                          <h3 className="font-serif-soft text-xl text-zinc-50 leading-snug">
                            {b.title}
                          </h3>
                          {b.author && (
                            <div className="text-xs text-zinc-400">{b.author}</div>
                          )}
                        </div>

                        {b.note && (
                          <p className="text-sm text-zinc-300 leading-relaxed">
                            {b.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)] text-xs">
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
    </motion.div>
  );
}
