"use client";

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { TRANSITION_BACKDROP, TRANSITION_MODAL } from "@/lib/motion";
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  BookOpen,
  ClipboardCheck,
  Compass,
  Dumbbell,
  Feather,
  Flower2,
  HardDrive,
  HeartHandshake,
  Layers,
  LayoutGrid,
  Lock,
  MessageCircleHeart,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Repeat,
  ScanSearch,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Wind,
  X,
} from "lucide-react";
import { FrameworkIcon } from "@/components/SemanticIcons";
import { isOurselvesHidden, type AppSpace } from "@/lib/appSpace";
import { openWelcomeTour } from "@/lib/onboarding";
import { getPrivacyLockConfig, lockSessionNow } from "@/lib/privacyLock";
import { sfx } from "@/lib/sfx";
import { THEME_OPTIONS, type ThemeId } from "@/lib/theme";
import { isWebMode, webListSoftSpots } from "@/lib/webStore";
import { APPENDIX_CONCEPTS } from "@/modules/appendix/appendixData";
import { FRAMEWORK_DEFS, type FrameworkIconKey } from "@/modules/assessment/frameworks";
import type { SoftSpotRecord } from "@/types/mirror";

interface PaletteItem {
  id: string;
  group: "Quick start" | "Go to" | "Your patterns" | "14 Lenses" | "Concepts" | "Controls";
  title: string;
  subtitle?: string;
  keywords: string;
  icon?: React.ComponentType<{ className?: string }>;
  lensIconId?: FrameworkIconKey;
  badge?: string;
  defaultVisible?: boolean;
  run: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
  space,
  theme,
  themeId,
  onToggleTheme,
  onSelectTheme,
  onOpenPause,
  sidebarCollapsed = false,
  onToggleSidebar,
  isMac = true,
}: {
  open: boolean;
  onClose: () => void;
  space: AppSpace;
  theme: "dark" | "light";
  themeId?: ThemeId;
  onToggleTheme: () => void;
  onSelectTheme?: (nextId: ThemeId) => void;
  onOpenPause: () => void;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  isMac?: boolean;
}) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [activeIdx, setActiveIdx] = useState(0);
  const [patterns, setPatterns] = useState<SoftSpotRecord[]>([]);
  const [ourselvesHidden, setOurselvesHidden] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => {
        setQuery("");
        setActiveIdx(0);
      }, 180);
      return () => clearTimeout(t);
    }

    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    setOurselvesHidden(isOurselvesHidden());

    // Lightly load saved personal patterns when opened so users can jump straight to them
    if (isWebMode()) {
      setPatterns(webListSoftSpots());
    } else {
      fetch("/api/soft-spots")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.softSpots) setPatterns(d.softSpots);
        })
        .catch(() => {});
    }

    return () => clearTimeout(focusTimer);
  }, [open]);

  const navigate = (href: string) => {
    sfx.tick(540);
    onClose();
    if (typeof window !== "undefined") {
      if (href.startsWith("/insights")) {
        const url = new URL(href, window.location.origin);
        const tabParam = url.searchParams.get("tab") || "reviews";
        window.dispatchEvent(
          new CustomEvent("lovemyself:journey-tab", { detail: { tab: tabParam } })
        );
      } else if (href.startsWith("/connections")) {
        const url = new URL(href, window.location.origin);
        const tabParam = url.searchParams.get("tab") || "care";
        window.dispatchEvent(
          new CustomEvent("lovemyself:connections-tab", { detail: { tab: tabParam } })
        );
      }
    }
    router.push(href);
  };

  const switchSpace = (to: AppSpace) => {
    onClose();
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("lovemyself:space-transition", { detail: { to } })
      );
    }
  };

  const allItems = useMemo<PaletteItem[]>(() => {
    const isUs = space === "ourselves";

    const quickAndNav: PaletteItem[] = [
      {
        id: "action-pulse",
        group: "Quick start",
        title: isUs ? "Start a Together Pulse" : "Start a 20s Pulse",
        subtitle: isUs
          ? "Check in on how connected you feel right now"
          : "Notice how you feel right now in 5 gentle taps",
        keywords: "pulse check in today mood wave quick log",
        icon: PlusCircle,
        badge: "20s",
        defaultVisible: true,
        run: () => navigate(isUs ? "/us/today" : "/check-in"),
      },
      {
        id: "action-pause",
        group: "Quick start",
        title: "Take a Breath",
        subtitle: "60-second breathing reset & grounding scripts",
        keywords: "take a breath pause ground breathe anxiety panic overwhelmed calm sos reset",
        icon: Wind,
        badge: "60s",
        defaultVisible: true,
        run: () => {
          sfx.tick(500);
          onClose();
          setTimeout(() => onOpenPause(), 90);
        },
      },
      {
        id: "action-self-check",
        group: "Quick start",
        title: isUs ? "Take Couples Deep Reflection" : "Take Deep Reflection",
        subtitle: isUs
          ? "18 questions across your 6 shared pillars"
          : "Short (18 Qs · ~2 min) or Extended (36 Qs) across 6 strengths",
        keywords: "deep reflection self check quiz assessment weekly scorecard snapshot short extended quick thorough",
        icon: ClipboardCheck,
        badge: isUs ? "3 min" : "2 min",
        defaultVisible: true,
        run: () => navigate(isUs ? "/us/check-in" : "/assessment"),
      },
      {
        id: "action-talk",
        group: "Quick start",
        title: isUs ? "Open Couples Talk" : "Talk it through",
        subtitle: "Private reflective conversation on your device",
        keywords: "talk chat vent therapy reflect rehearse conversation",
        icon: MessageCircleHeart,
        defaultVisible: true,
        run: () => navigate(isUs ? "/us/talk" : "/talk"),
      },
      {
        id: "action-practice",
        group: "Quick start",
        title: isUs ? "Couples Scenarios" : "Practice a Scenario",
        subtitle: "1-minute interactive conversation reps",
        keywords: "practice scenarios reps rehearse skills",
        icon: isUs ? HeartHandshake : Dumbbell,
        defaultVisible: true,
        run: () => navigate(isUs ? "/us/practice" : "/practice"),
      },
      {
        id: "action-flashcards",
        group: "Quick start",
        title: "Practice Deck: Emotional Maturity",
        subtitle: "10 calm flip-cards for boundaries, regulation, and repair",
        keywords: "flashcards practice deck cards boundaries regulation accountability repair differentiation",
        icon: Layers,
        run: () => navigate("/flashcards"),
      },
      // Full navigation items
      {
        id: "nav-summary",
        group: "Go to",
        title: "Summary",
        subtitle: "Personal maturity overview & daily anchor",
        keywords: "summary home dashboard scorecard",
        icon: LayoutGrid,
        run: () => navigate("/"),
      },
      {
        id: "nav-reflection",
        group: "Go to",
        title: "Mirror (Voice / Camera / Write)",
        subtitle: "Deeper private reflection on your device",
        keywords: "mirror reflection journal camera video voice audio biometric",
        icon: Sparkles,
        run: () => navigate("/check-in?mode=biometric"),
      },
      {
        id: "nav-patterns",
        group: "Go to",
        title: "Patterns",
        subtitle: "Recurring loops you're gently untangling",
        keywords: "patterns triggers soft spots loops wounds",
        icon: Feather,
        run: () => navigate("/patterns"),
      },
      {
        id: "nav-wins",
        group: "Go to",
        title: "Small Wins",
        subtitle: "Moments you showed up calmly or proudly",
        keywords: "small wins proud celebrate stickers",
        icon: Flower2,
        run: () => navigate("/wins"),
      },
      {
        id: "nav-epiphanies",
        group: "Go to",
        title: "Epiphanies & Timeless Library",
        subtitle: "Your commonplace book & 96 timeless insights",
        keywords: "epiphanies learnings library quotes wisdom notes",
        icon: BookOpen,
        run: () => navigate("/epiphanies"),
      },
      {
        id: "nav-review",
        group: "Go to",
        title: "Journey · Review",
        subtitle: "Your recent story - what shifted, what felt tender, and one small thread forward",
        keywords: "journey review story chapter reflections pattern synthesis blind spots weekly monthly summary",
        icon: ScanSearch,
        run: () => navigate("/insights"),
      },
      {
        id: "nav-journey",
        group: "Go to",
        title: "Journey · Trends",
        subtitle: "Steadiness curves, body tension, and feeling patterns over time",
        keywords: "journey insights analytics trends charts over time",
        icon: BarChart3,
        run: () => navigate("/insights?tab=trends"),
      },
      {
        id: "nav-yearbook",
        group: "Go to",
        title: "Journey · Yearbook",
        subtitle: "Annual reflection chapters, year-to-year peek, and keepsake story",
        keywords: "journey yearbook annual year review reflection chapters keepsake goals gratitude",
        icon: BookOpen,
        run: () => navigate("/insights?tab=yearbook"),
      },
      {
        id: "nav-canvas",
        group: "Go to",
        title: "Mind Canvas (Visual Map)",
        subtitle: "Freeform visual board for connecting patterns, epiphanies, and wins",
        keywords: "canvas map visual graph connect dots board mindmap",
        icon: Compass,
        run: () => navigate("/insights?tab=canvas"),
      },
      {
        id: "nav-markers",
        group: "Go to",
        title: "20 Maturity Markers",
        subtitle: "Detailed status checklist of 20 everyday emotional maturity markers",
        keywords: "20 markers checklist maturity status",
        icon: BarChart3,
        run: () => navigate("/insights?tab=markers"),
      },
      {
        id: "nav-connections",
        group: "Go to",
        title: "Connections · Care & Therapy",
        subtitle: "Therapists, session prep briefs, and finding care directories",
        keywords: "connections care therapy therapist counselor coach directories find help",
        icon: HeartHandshake,
        run: () => navigate("/connections"),
      },
      {
        id: "nav-connections-circle",
        group: "Go to",
        title: "Connections · Support Circle",
        subtitle: "Trusted friends, family, mentors, and support groups",
        keywords: "connections support circle friends family mentors group people",
        icon: HeartHandshake,
        run: () => navigate("/connections?tab=circle"),
      },
      {
        id: "nav-connections-library",
        group: "Go to",
        title: "Notes · Library",
        subtitle: "Bookmarked books, articles, videos, and podcasts",
        keywords: "notes remember library bookmarks books articles videos podcasts reading resources",
        icon: BookOpen,
        run: () => navigate("/library"),
      },
      {
        id: "nav-private-sync",
        group: "Go to",
        title: "Private Device Sync (Phone & Mac)",
        subtitle: "Pair devices with a QR code - zero-knowledge encrypted sync",
        keywords: "sync pair phone qr code backup recovery key cloud devices mobile",
        icon: Compass,
        run: () => navigate("/vault#sync"),
      },
      {
        id: "nav-install-pwa",
        group: "Go to",
        title: "Install LoveMyself on Home Screen",
        subtitle: "Run fullscreen like a native phone app with offline support",
        keywords: "install app pwa home screen iphone android mobile fullscreen",
        icon: Sparkles,
        run: () => navigate("/vault#install-app"),
      },
      {
        id: "nav-emotional-age",
        group: "Go to",
        title: "Emotional Maturity Age Guide",
        subtitle: "See how steadier ages show up across everyday moments",
        keywords: "emotional age maturity stages comparison examples 18 50",
        icon: Compass,
        run: () => navigate("/emotional-age"),
      },
      {
        id: "nav-reflection-archetypes",
        group: "Go to",
        title: "Reflection Archetypes (7 Styles)",
        subtitle: "Explore all 7 growth & protective styles on the maturity map",
        keywords:
          "archetypes personas styles calm connector self-aware responder growing anchor thoughtful peacekeeper deeply attuned careful defender guarded protector",
        icon: Sparkles,
        run: () => navigate("/emotional-age?tab=archetypes"),
      },
      ...(ourselvesHidden
        ? []
        : [
            {
              id: "nav-us-summary",
              group: "Go to" as const,
              title: "LoveOurselves · Our Summary",
              subtitle: "Shared couples harmony & pillars",
              keywords: "loveourselves couples partner relationship us summary",
              icon: HeartHandshake,
              run: () => navigate("/us"),
            },
            {
              id: "nav-us-loops",
              group: "Go to" as const,
              title: "LoveOurselves · Our Loops",
              subtitle: "Shared pause signals & repair rituals",
              keywords: "our loops couples patterns repair signals",
              icon: Repeat,
              run: () => navigate("/us/loops"),
            },
            {
              id: "nav-us-appreciations",
              group: "Go to" as const,
              title: "LoveOurselves · Appreciations",
              subtitle: "Little moments you love about each other",
              keywords: "appreciations gratitude couples jar thank you",
              icon: Sparkles,
              run: () => navigate("/us/appreciations"),
            },
          ]),
      {
        id: "nav-appendix",
        group: "Controls",
        title: "Appendix & Glossary",
        subtitle: "Compact definitions for concepts, lenses, and cues",
        keywords: "appendix glossary definitions concepts dictionary help terms",
        icon: BookMarked,
        defaultVisible: true,
        run: () => navigate("/appendix"),
      },
      ...(!ourselvesHidden || isUs
        ? [
            {
              id: "control-switch-space",
              group: "Controls" as const,
              title: isUs ? "Switch to LoveMyself" : "Switch to LoveOurselves",
              subtitle: isUs
                ? "Return to your personal quiet space"
                : "Open your shared couples space",
              keywords: "switch space lovemyself loveourselves couples personal mode",
              icon: HeartHandshake,
              defaultVisible: true,
              run: () => switchSpace(isUs ? "myself" : "ourselves"),
            },
          ]
        : []),
      ...(onToggleSidebar
        ? [
            {
              id: "control-sidebar",
              group: "Controls" as const,
              title: sidebarCollapsed ? "Show sidebar" : "Hide sidebar",
              subtitle: sidebarCollapsed
                ? "Pin the 4-room sidebar back open"
                : "Hide the sidebar (hover left edge to peek)",
              keywords:
                "sidebar collapse hide show expand toggle focus zen distraction free panel",
              icon: sidebarCollapsed ? PanelLeftOpen : PanelLeftClose,
              badge: isMac ? "⌘B" : "Ctrl B",
              defaultVisible: true,
              run: () => {
                onToggleSidebar();
                onClose();
              },
            },
          ]
        : []),
      {
        id: "control-theme",
        group: "Controls",
        title: theme === "dark" ? "Switch to Light theme" : "Switch to Dark theme",
        subtitle: "Flip Light / Dark within your current element",
        keywords: "theme dark light mode appearance colors",
        icon: theme === "dark" ? Sun : Moon,
        defaultVisible: true,
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      ...(onSelectTheme
        ? THEME_OPTIONS.filter((opt) => opt.id !== themeId).map((opt) => ({
            id: `control-theme-${opt.id}`,
            group: "Controls" as const,
            title: `Theme: ${opt.moodLabel} (${opt.name})`,
            subtitle: `${opt.feel} · ${opt.polarity === "light" ? "Light" : "Dark"} · ${opt.tagline}`,
            keywords: `theme element palette appearance ${opt.name} ${opt.moodLabel} ${opt.feel} ${opt.polarity}`,
            icon: Palette,
            run: () => {
              onSelectTheme(opt.id);
              onClose();
            },
          }))
        : []),
      {
        id: "control-settings",
        group: "Controls",
        title: "Settings & Privacy",
        subtitle: "Name, text size, spaces, privacy lock, storage, and local AI",
        keywords: "settings vault privacy export sync font size text oura names",
        icon: SlidersHorizontal,
        run: () => navigate("/vault"),
      },
      ...(!isWebMode()
        ? [
            {
              id: "control-updates",
              group: "Controls" as const,
              title: "Check for App Updates",
              subtitle: "Pull latest GitHub build and restart local Mac server",
              keywords: "update restart upgrade github pull latest version mac app",
              icon: Repeat,
              run: () => navigate("/vault#updates"),
            },
          ]
        : []),
      {
        id: "control-privacy-lock",
        group: "Controls",
        title: getPrivacyLockConfig()?.enabled ? "Lock space now" : "Set up Privacy Lock",
        subtitle: getPrivacyLockConfig()?.enabled
          ? "Close the frosted privacy veil right away (Cmd+Shift+L)"
          : "Add an optional 4-digit code or Touch ID / Face ID passkey",
        keywords: "lock pin passcode privacy code touch id face id passkey biometric 24 hour",
        icon: Lock,
        run: () => {
          onClose();
          if (getPrivacyLockConfig()?.enabled) {
            sfx.tick(440);
            lockSessionNow();
          } else {
            navigate("/vault#privacy-lock");
          }
        },
      },
      {
        id: "control-storage-health",
        group: "Controls",
        title: "Storage & Data Health",
        subtitle: "Monitor capacity, tidy caches, archive older history, or crunch data",
        keywords: "storage memory quota crunch archive tidy cleanup localstorage indexeddb vacuum space",
        icon: HardDrive,
        run: () => navigate("/vault#storage"),
      },
      {
        id: "control-tour",
        group: "Controls",
        title: "Replay welcome tour",
        subtitle: "Walk through the calm 4-step introduction again",
        keywords: "welcome tour intro onboarding walkthrough guide",
        icon: Sparkles,
        run: () => {
          onClose();
          setTimeout(() => openWelcomeTour(), 100);
        },
      },
    ];

    const patternItems: PaletteItem[] = patterns.map((p) => ({
      id: `pattern-${p.id}`,
      group: "Your patterns",
      title: p.title,
      subtitle: p.gentleAnchor || "Saved pattern",
      keywords: `pattern trigger ${p.title} ${p.gentleAnchor} ${p.protecting}`,
      icon: Feather,
      run: () => navigate("/patterns"),
    }));

    const lensItems: PaletteItem[] = FRAMEWORK_DEFS.map((fw) => ({
      id: `lens-${fw.id}`,
      group: "14 Lenses",
      title: fw.plainTitle,
      subtitle: fw.name,
      keywords: `lens framework ${fw.plainTitle} ${fw.name} ${fw.shortTag} ${fw.tooltip}`,
      lensIconId: fw.id,
      badge: fw.shortTag,
      run: () => navigate(`/lenses/${fw.id}`),
    }));

    const conceptItems: PaletteItem[] = APPENDIX_CONCEPTS.map((c) => ({
      id: `concept-${c.id}`,
      group: "Concepts",
      title: c.term,
      subtitle: c.summary,
      keywords: `concept definition glossary ${c.term} ${c.summary} ${c.cue}`,
      icon: BookMarked,
      run: () => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("lovemyself:appendix-query", { detail: { q: c.term } })
          );
        }
        navigate(`/appendix?q=${encodeURIComponent(c.term)}`);
      },
    }));

    return [...quickAndNav, ...patternItems, ...lensItems, ...conceptItems];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [space, theme, themeId, patterns, open, ourselvesHidden, sidebarCollapsed, isMac]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) {
      return allItems.filter((item) => item.defaultVisible);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle ?? ""} ${item.keywords}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      })
      .slice(0, 14);
  }, [allItems, deferredQuery]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  // Keyboard navigation inside the open palette
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
        return;
      }
      if (e.key === "Enter") {
        const chosen = filtered[activeIdx];
        if (chosen) {
          e.preventDefault();
          chosen.run();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, activeIdx, onClose]);

  // Keep active row softly scrolled into view
  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-palette-idx="${activeIdx}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIdx, open]);

  if (!mounted) return null;

  // Group filtered items while preserving flat keyboard index
  const grouped: { group: PaletteItem["group"]; items: { item: PaletteItem; flatIndex: number }[] }[] = [];
  filtered.forEach((item, flatIndex) => {
    const last = grouped[grouped.length - 1];
    if (last && last.group === item.group) {
      last.items.push({ item, flatIndex });
    } else {
      grouped.push({ group: item.group, items: [{ item, flatIndex }] });
    }
  });

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION_BACKDROP}
          onClick={onClose}
          className="fixed inset-0 z-[118] flex items-start justify-center bg-black/55 backdrop-blur-sm px-3 sm:px-4 pt-[max(1rem,6dvh)] sm:pt-[9dvh] pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search LoveMyself"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={TRANSITION_MODAL}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
          >
            {/* Calm Search Input Row */}
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <Search className="h-4 w-4 text-zinc-500 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search actions, lenses, concepts, or patterns..."
                className="palette-input flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="rounded-full p-1 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex rounded-md border border-[var(--border-subtle)] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                  esc
                </kbd>
              )}
            </div>

            {/* Quiet Scrollable Results */}
            <div
              ref={listRef}
              className="max-h-[min(70dvh,580px)] overflow-y-auto overscroll-contain px-2.5 pt-2 pb-3 space-y-2"
            >
              {grouped.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500 space-y-1">
                  <div>Nothing matched &ldquo;{query.trim()}&rdquo;</div>
                  <div className="text-[11px] text-zinc-600">
                    Try &ldquo;pulse&rdquo;, &ldquo;pause&rdquo;, &ldquo;IFS&rdquo;, &ldquo;repair&rdquo;, or &ldquo;theme&rdquo;
                  </div>
                </div>
              ) : (
                grouped.map((section) => (
                  <div key={section.group} className="space-y-0.5">
                    <div className="px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      {section.group}
                    </div>
                    {section.items.map(({ item, flatIndex }) => {
                      const active = flatIndex === activeIdx;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-palette-idx={flatIndex}
                          onMouseEnter={() => setActiveIdx(flatIndex)}
                          onClick={item.run}
                          className={`w-full flex items-center justify-between gap-3 rounded-2xl px-3 py-1.5 text-left transition cursor-pointer ${
                            active
                              ? "bg-white/[0.07] text-zinc-50"
                              : "text-zinc-300 hover:bg-white/[0.04]"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`flex h-8 w-8 items-center justify-center rounded-xl shrink-0 ${
                                active
                                  ? "bg-white/[0.09] text-zinc-100"
                                  : "bg-white/[0.03] text-zinc-400"
                              }`}
                            >
                              {item.lensIconId ? (
                                <FrameworkIcon id={item.lensIconId} className="h-4 w-4" />
                              ) : Icon ? (
                                <Icon className="h-4 w-4" />
                              ) : null}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-medium text-zinc-100 truncate">
                                {item.title}
                              </div>
                              {item.subtitle && (
                                <div className="text-[11px] text-zinc-400 truncate">
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {item.badge && (
                              <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-zinc-400">
                                {item.badge}
                              </span>
                            )}
                            {active && (
                              <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Whisper-quiet Keyboard Footer */}
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-2.5 text-[11px] text-zinc-500">
              <span>↑↓ move · ↵ open</span>
              <span>Private · on-device</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
