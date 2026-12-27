"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MotionConfig, motion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  LayoutGrid,
  Lock,
  MessageCircleHeart,
  Moon,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Wind,
} from "lucide-react";
import { AudioSanctuaryControl } from "@/components/AudioSanctuaryPopover";
import { BrandSpaceSwitcher } from "@/components/BrandSpaceSwitcher";
import { InitialLaunchSplash } from "@/components/InitialLaunchSplash";
import { OfflineBanner } from "@/components/OfflineBanner";
import { PageErrorBoundary } from "@/components/PageErrorBoundary";
import { RemindersControl } from "@/components/RemindersPopover";
import type { SpaceTransitionState } from "@/components/SpaceTransitionOverlay";

const SpaceTransitionOverlay = dynamic(
  () =>
    import("@/components/SpaceTransitionOverlay").then(
      (m) => m.SpaceTransitionOverlay
    ),
  { ssr: false }
);
const PauseGroundModal = dynamic(
  () => import("@/components/PauseGroundModal").then((m) => m.PauseGroundModal),
  { ssr: false }
);
const WelcomeIntroModal = dynamic(
  () => import("@/components/WelcomeIntroModal").then((m) => m.WelcomeIntroModal),
  { ssr: false }
);
const CommandPaletteModal = dynamic(
  () =>
    import("@/components/CommandPaletteModal").then((m) => m.CommandPaletteModal),
  { ssr: false }
);
const PrivacyLockScreen = dynamic(
  () => import("@/components/PrivacyLockScreen").then((m) => m.PrivacyLockScreen),
  { ssr: false }
);
const StorageWarningToast = dynamic(
  () =>
    import("@/components/StorageWarningToast").then(
      (m) => m.StorageWarningToast
    ),
  { ssr: false }
);

import { audioSanctuary } from "@/lib/audioController";
import {
  getPrivacyLockConfig,
  isSessionUnlocked,
  lockSessionNow,
  subscribePrivacyLock,
  type PrivacyLockConfig,
} from "@/lib/privacyLock";
import {
  getActiveSpace,
  getPersonalNames,
  saveCachedCouplesSpaces,
  savePersonalNames,
  setActiveCouplesSpaceId,
  setActiveSpace,
  setOurselvesHidden,
  subscribeActiveSpace,
  subscribePersonalNames,
  type AppSpace,
  type PersonalNames,
} from "@/lib/appSpace";
import { loadCouplesSpacesState, selectCouplesSpace } from "@/lib/couplesStore";
import {
  getOfflineState,
  installOfflineResilience,
  subscribeOfflineState,
  type OfflineSyncState,
} from "@/lib/offlineSync";
import {
  getOnboardingState,
  updateOnboardingState,
  type OnboardingState,
} from "@/lib/onboarding";
import { sfx } from "@/lib/sfx";
import {
  isWebMode,
  webListAssessments,
  webListCheckIns,
  webListWins,
} from "@/lib/webStore";

type RoomId = "home" | "practice" | "keep" | "journey";

interface SubTabItem {
  href: string;
  label: string;
}

interface NavRoom {
  id: RoomId;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  subTabs: SubTabItem[];
}

const MYSELF_ROOMS: NavRoom[] = [
  {
    id: "home",
    label: "Home",
    href: "/",
    icon: LayoutGrid,
    subTabs: [
      { href: "/", label: "Summary" },
      { href: "/check-in", label: "Today" },
      { href: "/assessment", label: "Self-Check" },
    ],
  },
  {
    id: "practice",
    label: "Practice",
    href: "/talk",
    icon: MessageCircleHeart,
    subTabs: [
      { href: "/talk", label: "Talk" },
      { href: "/practice", label: "Practice" },
    ],
  },
  {
    id: "keep",
    label: "Keep",
    href: "/patterns",
    icon: BookOpen,
    subTabs: [
      { href: "/patterns", label: "Patterns" },
      { href: "/wins", label: "Small Wins" },
      { href: "/epiphanies", label: "Epiphanies" },
    ],
  },
  {
    id: "journey",
    label: "Journey",
    href: "/insights",
    icon: BarChart3,
    subTabs: [],
  },
];

const OURSELVES_ROOMS: NavRoom[] = [
  {
    id: "home",
    label: "Home",
    href: "/us",
    icon: LayoutGrid,
    subTabs: [
      { href: "/us", label: "Our Summary" },
      { href: "/us/today", label: "Together" },
      { href: "/us/check-in", label: "Self-Check" },
    ],
  },
  {
    id: "practice",
    label: "Practice",
    href: "/us/talk",
    icon: MessageCircleHeart,
    subTabs: [
      { href: "/us/talk", label: "Couples Talk" },
      { href: "/us/practice", label: "Repair Practice" },
    ],
  },
  {
    id: "keep",
    label: "Keep",
    href: "/us/loops",
    icon: Sparkles,
    subTabs: [
      { href: "/us/loops", label: "Our Loops" },
      { href: "/us/appreciations", label: "Appreciations" },
    ],
  },
  {
    id: "journey",
    label: "Journey",
    href: "/us/journey",
    icon: BarChart3,
    subTabs: [],
  },
];

function getActiveRoomId(pathname: string, space: AppSpace): RoomId | null {
  if (space === "ourselves" || pathname.startsWith("/us")) {
    if (
      pathname === "/us" ||
      pathname.startsWith("/us/today") ||
      pathname.startsWith("/us/check-in")
    ) {
      return "home";
    }
    if (pathname.startsWith("/us/talk") || pathname.startsWith("/us/practice")) {
      return "practice";
    }
    if (
      pathname.startsWith("/us/loops") ||
      pathname.startsWith("/us/appreciations")
    ) {
      return "keep";
    }
    if (pathname.startsWith("/us/journey")) {
      return "journey";
    }
    return null;
  }

  if (
    pathname === "/" ||
    pathname.startsWith("/check-in") ||
    pathname.startsWith("/live") ||
    pathname.startsWith("/assessment")
  ) {
    return "home";
  }
  if (pathname.startsWith("/talk") || pathname.startsWith("/practice")) {
    return "practice";
  }
  if (
    pathname.startsWith("/patterns") ||
    pathname.startsWith("/soft-spots") ||
    pathname.startsWith("/wins") ||
    pathname.startsWith("/epiphanies")
  ) {
    return "keep";
  }
  if (
    pathname.startsWith("/insights") ||
    pathname.startsWith("/analytics") ||
    pathname.startsWith("/reviews") ||
    pathname.startsWith("/markers")
  ) {
    return "journey";
  }
  return null;
}

function isSubTabActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/us") return pathname === "/us";
  if (href === "/check-in") {
    return pathname.startsWith("/check-in") || pathname.startsWith("/live");
  }
  if (href === "/patterns") {
    return pathname.startsWith("/patterns") || pathname.startsWith("/soft-spots");
  }
  return pathname.startsWith(href);
}

interface HealthSummary {
  sqliteReady: boolean;
  ollama: { reachable: boolean; configuredModel: string; modelInstalled: boolean };
  whisper: { ready: boolean };
}

const RouteContentFrame = React.memo(function RouteContentFrame({
  pathname,
  isTalkRoute,
  hasSubTabs,
  children,
}: {
  pathname: string;
  isTalkRoute: boolean;
  hasSubTabs: boolean;
  children: React.ReactNode;
}) {
  return (
    <PageErrorBoundary resetKey={pathname}>
      {isTalkRoute ? (
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1 min-h-0 flex flex-col mx-auto w-full max-w-4xl px-4 sm:px-6 md:px-10"
        >
          {children}
        </motion.div>
      ) : (
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          className={`mx-auto w-full max-w-6xl px-5 sm:px-6 md:px-10 ${
            hasSubTabs ? "pt-5 pb-8 md:pt-7 md:pb-12" : "py-7 sm:py-8 md:py-10"
          }`}
        >
          {children}
        </motion.div>
      )}
    </PageErrorBoundary>
  );
});

export function AppShell({ children }: { children: React.ReactNode }) {
  // Install offline fetch interceptor synchronously before any child useEffect fetches
  if (typeof window !== "undefined") {
    installOfflineResilience();
  }

  const pathname = usePathname();
  const router = useRouter();
  const [space, setSpace] = useState<AppSpace>("myself");
  const [spaceTransition, setSpaceTransition] = useState<SpaceTransitionState | null>(null);
  const transitionTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [offlineState, setOfflineState] = useState<OfflineSyncState>(getOfflineState);
  const [troubleshootOpen, setTroubleshootOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [lockConfig, setLockConfig] = useState<PrivacyLockConfig | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const hiddenAtRef = useRef<number | null>(null);
  const [updateCount, setUpdateCount] = useState(0);
  const [isMac, setIsMac] = useState(true);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const webMode = isWebMode();

  useEffect(() => {
    installOfflineResilience();
    const unsubOffline = subscribeOfflineState(setOfflineState);
    const unsubSpace = subscribeActiveSpace(setSpace);
    const unsubNames = subscribePersonalNames(setNames);
    const syncLock = () => {
      const cfg = getPrivacyLockConfig();
      setLockConfig(cfg);
      const shouldLock = Boolean(cfg?.enabled && !isSessionUnlocked());
      setIsLocked(shouldLock);
      if (shouldLock) {
        audioSanctuary.stopSpeaking();
      }
    };
    syncLock();
    const unsubLock = subscribePrivacyLock(syncLock);

    const onVisChange = () => {
      document.documentElement.setAttribute(
        "data-tab-hidden",
        document.visibilityState === "hidden" ? "1" : "0"
      );
      const cfg = getPrivacyLockConfig();
      if (!cfg?.enabled || cfg.autoLockMinutes === 0) return;
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === "visible" && hiddenAtRef.current) {
        const awayMs = Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (awayMs >= cfg.autoLockMinutes * 60_000) {
          lockSessionNow();
        }
      }
    };
    document.addEventListener("visibilitychange", onVisChange);

    setMounted(true);
    setIsMac(
      typeof navigator !== "undefined" &&
        /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
    );
    setNames(getPersonalNames());
    const initialOnboarding = getOnboardingState();
    const initialSpace = pathname.startsWith("/us") ? "ourselves" : getActiveSpace();
    setSpace(initialSpace);
    document.documentElement.setAttribute("data-space", initialSpace);

    const current = document.documentElement.getAttribute("data-theme");
    if (current === "light" || current === "dark") {
      setTheme(current);
    }

    let welcomeTimer: ReturnType<typeof setTimeout> | null = null;
    const needsOnboardingCheck = !initialOnboarding.introSeen;

    const applyActivityCheck = (hasActivity: boolean) => {
      if (hasActivity) {
        const patch: Partial<OnboardingState> = { introSeen: true };
        updateOnboardingState(patch);
      } else if (!initialOnboarding.introSeen) {
        welcomeTimer = setTimeout(() => setWelcomeOpen(true), 980);
      }
    };

    const onOpenWelcome = () => {
      setWelcomeOpen(true);
      sfx.tick(520);
    };
    window.addEventListener("lovemyself:open-welcome", onOpenWelcome);

    if (webMode) {
      void loadCouplesSpacesState();
      if (needsOnboardingCheck) {
        const hasWebActivity =
          webListCheckIns(1).length > 0 ||
          webListAssessments().length > 0 ||
          webListWins().length > 0;
        applyActivityCheck(hasWebActivity);
      }
      return () => {
        if (welcomeTimer) clearTimeout(welcomeTimer);
        unsubOffline();
        unsubSpace();
        unsubNames();
        unsubLock();
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("lovemyself:open-welcome", onOpenWelcome);
      };
    }

    if (needsOnboardingCheck) {
      fetch("/api/analytics")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const hasLocalActivity = Boolean(
            (d?.summary?.totalCheckIns ?? 0) > 0 ||
              (d?.assessmentTimeline?.length ?? 0) > 0
          );
          applyActivityCheck(hasLocalActivity);
        })
        .catch(() => {});
    }

    const fetchHealth = () => {
      fetch("/api/health")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setHealth(d);
        })
        .catch(() => {});
    };

    // Hydrate saved names, active chapter & hidden preference from local SQLite if present
    fetch("/api/couples/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.spaces)) {
          saveCachedCouplesSpaces(d.spaces);
        }
        if (typeof d?.ourselvesHidden === "boolean") {
          setOurselvesHidden(d.ourselvesHidden);
        }
        if (typeof d?.activeSpaceId === "string" && d.activeSpaceId) {
          setActiveCouplesSpaceId(d.activeSpaceId);
        }
        if (d?.profile && (d.profile.myName || d.profile.partnerName)) {
          savePersonalNames(d.profile);
        }
      })
      .catch(() => {});

    fetchHealth();
    const onSynced = () => fetchHealth();
    window.addEventListener("lovemyself:synced", onSynced);

    // Quietly check GitHub once per 10-minute session window in Local Mac mode
    let updateCheckTimer: ReturnType<typeof setTimeout> | null = null;
    const onUpdateInfo = (ev: Event) => {
      const detail = (ev as CustomEvent<{ behindCount?: number }>).detail;
      if (typeof detail?.behindCount === "number") {
        setUpdateCount(detail.behindCount);
      }
    };
    window.addEventListener("lovemyself:update-info", onUpdateInfo);

    try {
      const cachedRaw = window.sessionStorage.getItem("lovemyself_update_check_v1");
      const cached = cachedRaw
        ? (JSON.parse(cachedRaw) as { checkedAt?: number; behindCount?: number })
        : null;
      const fresh = cached?.checkedAt && Date.now() - cached.checkedAt < 10 * 60 * 1000;
      if (fresh && typeof cached.behindCount === "number") {
        setUpdateCount(cached.behindCount);
      } else {
        updateCheckTimer = setTimeout(() => {
          fetch("/api/system/update?fetch=1", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.supported && typeof d.behindCount === "number") {
                setUpdateCount(d.behindCount);
                try {
                  window.sessionStorage.setItem(
                    "lovemyself_update_check_v1",
                    JSON.stringify({
                      checkedAt: Date.now(),
                      behindCount: d.behindCount,
                      latestCommit: d.latestCommit || "",
                    })
                  );
                } catch {
                  // ignore
                }
              }
            })
            .catch(() => {});
        }, 3500);
      }
    } catch {
      // ignore
    }

    return () => {
      if (welcomeTimer) clearTimeout(welcomeTimer);
      unsubOffline();
      unsubSpace();
      unsubNames();
      unsubLock();
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("lovemyself:open-welcome", onOpenWelcome);
      window.removeEventListener("lovemyself:synced", onSynced);
      window.removeEventListener("lovemyself:update-info", onUpdateInfo);
      if (updateCheckTimer) clearTimeout(updateCheckTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webMode]);

  // Keep space in sync automatically when navigating to /us* or personal routes
  useEffect(() => {
    if (pathname.startsWith("/us")) {
      setSpace("ourselves");
      setActiveSpace("ourselves");
    } else if (!pathname.startsWith("/vault") && !pathname.startsWith("/appendix")) {
      setSpace("myself");
      setActiveSpace("myself");
    }
  }, [pathname]);

  // Choreographed full-screen transition between LoveMyself and LoveOurselves
  useEffect(() => {
    const onSpaceTransition = (event: Event) => {
      const detail = (
        event as CustomEvent<{ to?: AppSpace; couplesSpaceId?: string }>
      ).detail;
      const targetSpace = detail?.to;
      if (targetSpace !== "myself" && targetSpace !== "ourselves") return;

      if (targetSpace === "ourselves" && detail?.couplesSpaceId) {
        void selectCouplesSpace(detail.couplesSpaceId);
      }

      transitionTimersRef.current.forEach((t) => clearTimeout(t));
      transitionTimersRef.current = [];

      sfx.spaceShift(targetSpace);
      setSpaceTransition({ id: Date.now(), to: targetSpace });

      const swapTimer = setTimeout(() => {
        setActiveSpace(targetSpace);
        setSpace(targetSpace);
        router.push(targetSpace === "ourselves" ? "/us" : "/");
      }, 300);

      const clearTimer = setTimeout(() => {
        setSpaceTransition(null);
      }, 880);

      transitionTimersRef.current = [swapTimer, clearTimer];
    };

    window.addEventListener("lovemyself:space-transition", onSpaceTransition);
    return () => {
      window.removeEventListener("lovemyself:space-transition", onSpaceTransition);
      transitionTimersRef.current.forEach((t) => clearTimeout(t));
    };
  }, [router]);

  // Global shortcuts: Cmd/Ctrl + K (Search), Cmd/Ctrl + Shift + G (Pause & Ground), Cmd/Ctrl + Shift + L (Lock)
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        sfx.tick(520);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        setPauseOpen((prev) => !prev);
        sfx.tick(480);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "l") {
        if (getPrivacyLockConfig()?.enabled) {
          e.preventDefault();
          setPaletteOpen(false);
          lockSessionNow();
          sfx.tick(420);
        }
      }
    };
    const onOpenPause = () => {
      setPauseOpen(true);
      sfx.tick(480);
    };
    window.addEventListener("keydown", onShortcut);
    window.addEventListener("lovemyself:open-pause", onOpenPause);
    return () => {
      window.removeEventListener("keydown", onShortcut);
      window.removeEventListener("lovemyself:open-pause", onOpenPause);
    };
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem("mirror_theme", next);
    } catch {
      // ignore
    }
    sfx.tick(next === "light" ? 640 : 460);
  };

  const serverOffline = !webMode && offlineState.status === "offline";
  const allLocalReady = Boolean(
    !serverOffline &&
      health?.sqliteReady &&
      health?.ollama.reachable &&
      health?.ollama.modelInstalled &&
      health?.whisper.ready
  );

  const isTalkRoute = pathname.startsWith("/talk") || pathname.startsWith("/us/talk");
  const rooms = space === "ourselves" ? OURSELVES_ROOMS : MYSELF_ROOMS;
  const activeRoomId = getActiveRoomId(pathname, space);
  const activeRoom = rooms.find((r) => r.id === activeRoomId) ?? null;
  const subTabs = activeRoom?.subTabs ?? [];
  const hasSubTabs = subTabs.length > 0;
  const isSettingsActive = pathname.startsWith("/vault");

  return (
    <MotionConfig reducedMotion="user">
      <InitialLaunchSplash />
      <div
        className={`relative bg-[var(--bg-obsidian)] text-[var(--text-primary)] overflow-x-clip transition-colors duration-200 flex flex-col ${
          isTalkRoute ? "h-[100dvh] overflow-hidden" : "min-h-screen"
        }`}
      >
        {/* Subtle warm atmospheric wash (shifts gently warmer in LoveOurselves) */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <div
            className={`absolute -top-48 left-1/4 h-[520px] w-[720px] rounded-full blur-[160px] transition-all duration-500 ${
              space === "ourselves"
                ? theme === "dark"
                  ? "bg-[#cfa397]/[0.06] opacity-100"
                  : "bg-[#cfa397]/[0.2] opacity-100"
                : theme === "dark"
                  ? "bg-[#dfc9ae]/[0.045] opacity-100"
                  : "bg-[#dfc9ae]/[0.22] opacity-100"
            }`}
          />
          <div
            className={`absolute bottom-0 right-1/4 h-[420px] w-[580px] rounded-full blur-[150px] transition-all duration-500 ${
              theme === "dark"
                ? "bg-[#a8b19d]/[0.035] opacity-100"
                : "bg-[#a8b19d]/[0.16] opacity-100"
            }`}
          />
        </div>

        {/* ==================== DESKTOP AIRY TOP BAR (md+) ==================== */}
        <header className="hidden md:block sticky top-0 z-40 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/85 backdrop-blur-xl transition-colors duration-200">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-6 lg:px-10">
            {/* Left: Quiet Brand Space Switcher */}
            <div className="flex items-center gap-2 shrink-0 min-w-[140px]">
              <BrandSpaceSwitcher space={space} names={names} compact />
            </div>

            {/* Center: 4 Calm Rooms Floating Pill Bar */}
            <nav
              aria-label="Main navigation"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-1"
            >
              {rooms.map((room) => {
                const active = activeRoomId === room.id;
                return (
                  <Link
                    key={`${space}-${room.id}`}
                    href={room.href}
                    onClick={() => sfx.tick(active ? 440 : 540)}
                    className={`relative rounded-full px-4 py-1.5 text-xs font-medium transition-colors duration-200 ${
                      active
                        ? "text-zinc-950"
                        : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="desktop-top-room-active"
                        transition={{
                          type: "spring",
                          stiffness: 380,
                          damping: 34,
                          mass: 0.7,
                        }}
                        className="absolute inset-0 rounded-full bg-zinc-100"
                      />
                    )}
                    <span className="relative z-10">{room.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Right: Compact Calm Utility Cluster */}
            <div className="flex items-center justify-end gap-1 shrink-0 min-w-[140px]">
              {serverOffline && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(520);
                    setTroubleshootOpen(true);
                  }}
                  title="Local server paused - click to troubleshoot"
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/15 transition cursor-pointer mr-1"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                  {offlineState.pendingCount > 0
                    ? `Offline · ${offlineState.pendingCount}`
                    : "Offline"}
                </button>
              )}

              {!webMode && !serverOffline && updateCount > 0 && (
                <Link
                  href="/vault#updates"
                  onClick={() => sfx.tick(560)}
                  title="New version ready on GitHub - open Settings to update"
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/15 transition mr-1"
                >
                  <RotateCcw className="h-3 w-3 text-emerald-300" />
                  <span className="hidden lg:inline">Update</span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => {
                  sfx.tick(480);
                  setPauseOpen(true);
                }}
                title="Pause & Ground - 60s breathing reset (Cmd+Shift+G)"
                aria-label="Open Pause and Ground"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.15] px-2.5 lg:px-3 py-1.5 text-xs font-medium text-emerald-200 transition cursor-pointer"
              >
                <Wind className="h-3.5 w-3.5 text-emerald-300" />
                <span className="hidden lg:inline text-[11px]">Pause</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.tick(520);
                  setPaletteOpen(true);
                }}
                title={`Quick search & actions (${isMac ? "⌘K" : "Ctrl+K"})`}
                aria-label="Search"
                className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
              >
                <Search className="h-4 w-4" />
                <kbd className="hidden xl:inline font-mono text-[10px] text-zinc-500">
                  {isMac ? "⌘K" : "Ctrl K"}
                </kbd>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                aria-label={
                  theme === "dark"
                    ? "Switch to warm light theme"
                    : "Switch to warm dark theme"
                }
                title={
                  theme === "dark"
                    ? "Switch to Warm Linen (Light)"
                    : "Switch to Cozy Umber (Dark)"
                }
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>

              <RemindersControl align="right" />
              <AudioSanctuaryControl align="right" />

              {lockConfig?.enabled && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(440);
                    lockSessionNow();
                  }}
                  title="Lock space now (Cmd+Shift+L)"
                  aria-label="Lock space now"
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" />
                </button>
              )}

              <Link
                href="/vault"
                onClick={() => sfx.tick(500)}
                aria-label="Settings"
                title={
                  allLocalReady
                    ? "Settings (100% Offline: SQLite, Ollama, and whisper.cpp ready)"
                    : "Settings & Privacy"
                }
                className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
                  isSettingsActive
                    ? "bg-white/[0.09] text-zinc-100"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {!webMode && (
                  <span
                    className={`absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ${
                      serverOffline
                        ? "bg-amber-400"
                        : allLocalReady
                          ? "bg-emerald-400"
                          : health
                            ? "bg-amber-400/80"
                            : "bg-zinc-600"
                    }`}
                  />
                )}
              </Link>
            </div>
          </div>
        </header>

        {/* ==================== MOBILE MINIMAL TOP HEADER (< md) ==================== */}
        <header className="flex md:hidden sticky top-0 z-40 shrink-0 h-14 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/92 backdrop-blur-xl px-3.5">
          <div className="min-w-0 flex-1">
            <BrandSpaceSwitcher space={space} names={names} compact />
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.tick(480);
                setPauseOpen(true);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-emerald-300 hover:bg-emerald-500/12 transition cursor-pointer"
              aria-label="Open Pause and Ground"
              title="Pause & Ground (60s reset)"
            >
              <Wind className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.tick(520);
                setPaletteOpen(true);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
              aria-label="Open quick search"
              title="Search"
            >
              <Search className="h-4 w-4" />
            </button>
            <AudioSanctuaryControl align="right" />
            <Link
              href="/vault"
              onClick={() => sfx.tick(500)}
              aria-label="Settings"
              className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
                isSettingsActive
                  ? "bg-white/[0.09] text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              {!webMode && (serverOffline || updateCount > 0) && (
                <span
                  className={`absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ${
                    serverOffline ? "bg-amber-400 animate-pulse" : "bg-emerald-400"
                  }`}
                />
              )}
            </Link>
          </div>
        </header>

        {/* Offline Banner (when local server is unavailable) */}
        <OfflineBanner
          troubleshootOpen={troubleshootOpen}
          onCloseTroubleshoot={() => setTroubleshootOpen(false)}
          onOpenTroubleshoot={() => setTroubleshootOpen(true)}
        />

        {/* ==================== CALM ROOM SUB-TABS (Desktop & Mobile) ==================== */}
        {hasSubTabs && (
          <div
            className={`relative z-20 shrink-0 flex justify-center px-4 ${
              isTalkRoute ? "pt-2.5 pb-1" : "pt-4 pb-0.5 md:pt-5"
            }`}
          >
            <nav
              aria-label={`${activeRoom?.label || "Section"} views`}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-1 max-w-full overflow-x-auto"
            >
              {subTabs.map((tab) => {
                const active = isSubTabActive(pathname, tab.href);
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    onClick={() => sfx.tick(active ? 440 : 540)}
                    className={`relative shrink-0 rounded-full px-3.5 py-1 text-xs font-medium transition-colors duration-200 ${
                      active
                        ? "text-zinc-950"
                        : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={`room-subtab-${space}-${activeRoomId}`}
                        transition={{
                          type: "spring",
                          stiffness: 400,
                          damping: 34,
                          mass: 0.65,
                        }}
                        className="absolute inset-0 rounded-full bg-zinc-100"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}

        {/* ==================== MAIN CONTENT CANVAS ==================== */}
        <main
          className={`relative z-10 flex-1 min-w-0 ${
            isTalkRoute
              ? "min-h-0 flex flex-col overflow-hidden pb-16 md:pb-0"
              : "pb-24 md:pb-12"
          }`}
        >
          <RouteContentFrame
            pathname={pathname}
            isTalkRoute={isTalkRoute}
            hasSubTabs={hasSubTabs}
          >
            {children}
          </RouteContentFrame>
        </main>

        {/* ==================== NATIVE MOBILE 4-TAB BOTTOM BAR (< md) ==================== */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/92 backdrop-blur-2xl pb-[env(safe-area-inset-bottom)]"
        >
          <div className="mx-auto grid h-16 max-w-lg grid-cols-4 items-center px-2">
            {rooms.map((room) => {
              const Icon = room.icon;
              const active = activeRoomId === room.id;
              return (
                <Link
                  key={`mobile-${space}-${room.id}`}
                  href={room.href}
                  onClick={() => sfx.tick(active ? 440 : 540)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
                    active ? "text-zinc-50" : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  <span
                    className={`flex items-center justify-center rounded-full px-3.5 py-1 transition-colors ${
                      active ? "bg-white/[0.1] text-zinc-50" : "bg-transparent"
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="text-[11px] font-medium leading-none">
                    {room.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>

        {mounted && spaceTransition && (
          <SpaceTransitionOverlay
            transition={spaceTransition}
            names={names}
            theme={theme}
          />
        )}

        {mounted && paletteOpen && (
          <CommandPaletteModal
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            space={space}
            theme={theme}
            onToggleTheme={toggleTheme}
            onOpenPause={() => setPauseOpen(true)}
          />
        )}

        {mounted && welcomeOpen && (
          <WelcomeIntroModal
            open={welcomeOpen}
            onClose={() => setWelcomeOpen(false)}
          />
        )}

        {mounted && isLocked && lockConfig && (
          <PrivacyLockScreen
            open={isLocked}
            config={lockConfig}
            onUnlocked={() => setIsLocked(false)}
            onOpenPause={() => setPauseOpen(true)}
          />
        )}

        {mounted && <StorageWarningToast />}

        {mounted &&
          pauseOpen &&
          createPortal(
            <PauseGroundModal
              open={pauseOpen}
              onClose={() => setPauseOpen(false)}
              space={space}
              names={names}
            />,
            document.body
          )}
      </div>
    </MotionConfig>
  );
}
