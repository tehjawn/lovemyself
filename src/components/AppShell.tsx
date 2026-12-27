"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowUpRight,
  BarChart3,
  BookMarked,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  Download,
  Dumbbell,
  Feather,
  Flower2,
  HeartHandshake,
  LayoutGrid,
  Lock,
  Menu,
  MessageCircleHeart,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Repeat,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Wind,
  X,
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
  () => import("@/components/CommandPaletteModal").then((m) => m.CommandPaletteModal),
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
  subscribeOnboarding,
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

const MYSELF_NAV_GROUPS = [
  {
    label: "Check in",
    items: [
      { href: "/", label: "Summary", icon: LayoutGrid },
      { href: "/check-in", label: "Today", icon: PlusCircle },
      { href: "/assessment", label: "Self-Check", icon: ClipboardCheck },
    ],
  },
  {
    label: "Work through",
    items: [
      { href: "/talk", label: "Talk", icon: MessageCircleHeart },
      { href: "/practice", label: "Practice", icon: Dumbbell },
      { href: "/patterns", label: "Patterns", icon: Feather },
    ],
  },
  {
    label: "Reflect",
    items: [
      { href: "/wins", label: "Small Wins", icon: Flower2 },
      { href: "/epiphanies", label: "Epiphanies", icon: BookOpen },
      { href: "/insights", label: "Journey", icon: BarChart3 },
    ],
  },
];

const OURSELVES_NAV_GROUPS = [
  {
    label: "Check in",
    items: [
      { href: "/us", label: "Our Summary", icon: LayoutGrid },
      { href: "/us/today", label: "Together", icon: PlusCircle },
      { href: "/us/check-in", label: "Couples Self-Check", icon: ClipboardCheck },
    ],
  },
  {
    label: "Work through",
    items: [
      { href: "/us/talk", label: "Couples Talk", icon: MessageCircleHeart },
      { href: "/us/practice", label: "Repair Practice", icon: HeartHandshake },
      { href: "/us/loops", label: "Our Loops", icon: Repeat },
    ],
  },
  {
    label: "Reflect",
    items: [
      { href: "/us/appreciations", label: "Appreciations", icon: Sparkles },
      { href: "/us/journey", label: "Our Journey", icon: BarChart3 },
    ],
  },
];

interface HealthSummary {
  sqliteReady: boolean;
  ollama: { reachable: boolean; configuredModel: string; modelInstalled: boolean };
  whisper: { ready: boolean };
}

const RouteContentFrame = React.memo(function RouteContentFrame({
  pathname,
  isTalkRoute,
  sidebarCollapsed,
  children,
}: {
  pathname: string;
  isTalkRoute: boolean;
  sidebarCollapsed: boolean;
  children: React.ReactNode;
}) {
  return (
    <PageErrorBoundary resetKey={pathname}>
      {isTalkRoute ? (
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1 min-h-0 flex flex-col mx-auto w-full max-w-4xl px-4 sm:px-6 md:px-10"
        >
          {children}
        </motion.div>
      ) : (
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className={`mx-auto max-w-6xl px-5 py-7 sm:px-6 sm:py-8 md:px-12 md:py-11 transition-[padding] duration-200 ${
            sidebarCollapsed ? "lg:pl-16" : ""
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
  const [onboarding, setOnboarding] = useState<OnboardingState>({
    introSeen: true,
    sidebarMode: "full",
    sidebarModeManual: false,
    sidebarCollapsed: false,
  });
  const [moreToolsOpen, setMoreToolsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarPeekOpen, setSidebarPeekOpen] = useState(false);
  const peekOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekSwitcherOpenRef = useRef(false);
  const peekHoveredRef = useRef(false);
  const [mounted, setMounted] = useState(false);

  const webMode = isWebMode();

  useEffect(() => {
    installOfflineResilience();
    const unsubOffline = subscribeOfflineState(setOfflineState);
    const unsubSpace = subscribeActiveSpace(setSpace);
    const unsubNames = subscribePersonalNames(setNames);
    const unsubOnboarding = subscribeOnboarding(setOnboarding);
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
    setOnboarding(initialOnboarding);
    const initialSpace = pathname.startsWith("/us") ? "ourselves" : getActiveSpace();
    setSpace(initialSpace);
    document.documentElement.setAttribute("data-space", initialSpace);

    const current = document.documentElement.getAttribute("data-theme");
    if (current === "light" || current === "dark") {
      setTheme(current);
    }

    let welcomeTimer: ReturnType<typeof setTimeout> | null = null;
    const needsOnboardingCheck =
      !initialOnboarding.introSeen ||
      (initialOnboarding.sidebarMode === "quiet" &&
        !initialOnboarding.sidebarModeManual);

    const applyActivityCheck = (hasActivity: boolean) => {
      if (hasActivity) {
        const patch: Partial<OnboardingState> = {};
        if (!initialOnboarding.introSeen) patch.introSeen = true;
        if (!initialOnboarding.sidebarModeManual && initialOnboarding.sidebarMode === "quiet") {
          patch.sidebarMode = "full";
        }
        if (Object.keys(patch).length > 0) {
          updateOnboardingState(patch);
        }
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
        unsubOnboarding();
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
      unsubOnboarding();
      unsubLock();
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("lovemyself:open-welcome", onOpenWelcome);
      window.removeEventListener("lovemyself:synced", onSynced);
      window.removeEventListener("lovemyself:update-info", onUpdateInfo);
      if (updateCheckTimer) clearTimeout(updateCheckTimer);
    };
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

      // Swap space & route cleanly behind the frosted veil once fully opaque
      const swapTimer = setTimeout(() => {
        setActiveSpace(targetSpace);
        setSpace(targetSpace);
        router.push(targetSpace === "ourselves" ? "/us" : "/");
      }, 300);

      // Part the veil gently after the emblem morph completes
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

  // Global shortcuts: Cmd/Ctrl + B (Toggle sidebar), Cmd/Ctrl + K (Search), Cmd/Ctrl + Shift + G (Pause & Ground)
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === "b"
      ) {
        e.preventDefault();
        if (window.innerWidth < 1024) {
          setMobileMenuOpen((prev) => {
            sfx.tick(prev ? 440 : 540);
            return !prev;
          });
        } else {
          const next = !getOnboardingState().sidebarCollapsed;
          updateOnboardingState({ sidebarCollapsed: next });
          sfx.tick(next ? 440 : 560);
        }
        return;
      }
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

  // Close mobile drawer & floating sidebar peek automatically on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    if (peekOpenTimerRef.current) clearTimeout(peekOpenTimerRef.current);
    if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
    setSidebarPeekOpen(false);
  }, [pathname]);

  // Reset floating peek whenever the docked sidebar is expanded again, and allow Escape to dismiss peek
  useEffect(() => {
    if (!onboarding.sidebarCollapsed) {
      if (peekOpenTimerRef.current) clearTimeout(peekOpenTimerRef.current);
      if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
      setSidebarPeekOpen(false);
      return;
    }
    if (!sidebarPeekOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSidebarPeekOpen(false);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onboarding.sidebarCollapsed, sidebarPeekOpen]);

  useEffect(() => {
    return () => {
      if (peekOpenTimerRef.current) clearTimeout(peekOpenTimerRef.current);
      if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
    };
  }, []);

  // Lock background scroll & allow Escape to close drawer
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  const clearPeekTimers = () => {
    if (peekOpenTimerRef.current) {
      clearTimeout(peekOpenTimerRef.current);
      peekOpenTimerRef.current = null;
    }
    if (peekCloseTimerRef.current) {
      clearTimeout(peekCloseTimerRef.current);
      peekCloseTimerRef.current = null;
    }
  };

  const closePeekImmediately = () => {
    clearPeekTimers();
    peekSwitcherOpenRef.current = false;
    peekHoveredRef.current = false;
    setSidebarPeekOpen(false);
  };

  const schedulePeekOpen = (e?: React.PointerEvent | React.MouseEvent) => {
    if (!onboarding.sidebarCollapsed) return;
    // Do not pop open while dragging/panning (e.g. Mind Canvas) or selecting text
    if (e && "buttons" in e && e.buttons !== 0) return;
    peekHoveredRef.current = true;
    if (peekCloseTimerRef.current) {
      clearTimeout(peekCloseTimerRef.current);
      peekCloseTimerRef.current = null;
    }
    if (sidebarPeekOpen || peekOpenTimerRef.current) return;
    peekOpenTimerRef.current = setTimeout(() => {
      peekOpenTimerRef.current = null;
      setSidebarPeekOpen(true);
    }, 240);
  };

  const keepPeekAlive = () => {
    peekHoveredRef.current = true;
    if (peekCloseTimerRef.current) {
      clearTimeout(peekCloseTimerRef.current);
      peekCloseTimerRef.current = null;
    }
  };

  const schedulePeekClose = () => {
    peekHoveredRef.current = false;
    if (peekOpenTimerRef.current) {
      clearTimeout(peekOpenTimerRef.current);
      peekOpenTimerRef.current = null;
    }
    if (peekSwitcherOpenRef.current) return;
    if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
    peekCloseTimerRef.current = setTimeout(() => {
      peekCloseTimerRef.current = null;
      if (!peekSwitcherOpenRef.current && !peekHoveredRef.current) {
        setSidebarPeekOpen(false);
      }
    }, 280);
  };

  const handlePeekSwitcherOpenChange = React.useCallback((isOpen: boolean) => {
    peekSwitcherOpenRef.current = isOpen;
    if (isOpen) {
      if (peekCloseTimerRef.current) {
        clearTimeout(peekCloseTimerRef.current);
        peekCloseTimerRef.current = null;
      }
    } else if (!peekHoveredRef.current) {
      if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
      peekCloseTimerRef.current = setTimeout(() => {
        peekCloseTimerRef.current = null;
        if (!peekSwitcherOpenRef.current && !peekHoveredRef.current) {
          setSidebarPeekOpen(false);
        }
      }, 280);
    }
  }, []);

  const toggleSidebarCollapsed = () => {
    const next = !onboarding.sidebarCollapsed;
    clearPeekTimers();
    setSidebarPeekOpen(false);
    updateOnboardingState({ sidebarCollapsed: next });
    sfx.tick(next ? 440 : 560);
  };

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

  const isTrendsActive =
    pathname.startsWith("/insights") ||
    pathname.startsWith("/analytics") ||
    pathname.startsWith("/reviews") ||
    pathname.startsWith("/markers");

  const isDailyActive =
    pathname.startsWith("/check-in") || pathname.startsWith("/live");

  const isTalkRoute = pathname.startsWith("/talk") || pathname.startsWith("/us/talk");
  const navGroups = space === "ourselves" ? OURSELVES_NAV_GROUPS : MYSELF_NAV_GROUPS;
  const primaryNavGroup = navGroups[0];
  const secondaryNavGroups = navGroups.slice(1);
  const secondaryItemCount = secondaryNavGroups.reduce(
    (sum, g) => sum + g.items.length,
    0
  );
  const isQuietSidebar = onboarding.sidebarMode === "quiet";
  const sidebarCollapsed = onboarding.sidebarCollapsed;
  const sidebarShortcutLabel = isMac ? "⌘B" : "Ctrl+B";

  const isNavItemActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/us") return pathname === "/us";
    if (href === "/insights") return isTrendsActive;
    if (href === "/check-in") return isDailyActive;
    if (href === "/patterns") {
      return pathname.startsWith("/patterns") || pathname.startsWith("/soft-spots");
    }
    return pathname.startsWith(href);
  };

  const activeInSecondary = secondaryNavGroups.some((g) =>
    g.items.some((item) => isNavItemActive(item.href))
  );
  const showSecondaryNav = !isQuietSidebar || moreToolsOpen || activeInSecondary;

  return (
    <MotionConfig reducedMotion="user">
    <InitialLaunchSplash />
    <div className="relative min-h-screen bg-[var(--bg-obsidian)] text-[var(--text-primary)] overflow-x-clip transition-colors duration-200">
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

      <div className="relative z-10 flex min-h-screen w-full">
        {/* Quiet Warm Stone Sidebar - collapsible on desktop via Cmd/Ctrl + B */}
        <div
          className={`hidden lg:block sticky top-0 h-screen shrink-0 z-40 overflow-hidden transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarCollapsed ? "lg:w-0" : "lg:w-64"
          }`}
        >
          <aside
            aria-hidden={sidebarCollapsed}
            className={`flex h-full w-64 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-5 py-7 transition-[transform,opacity,visibility,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              sidebarCollapsed
                ? "-translate-x-3 opacity-0 invisible pointer-events-none"
                : "translate-x-0 opacity-100 visible"
            }`}
          >
            <div className="space-y-6 overflow-y-auto -mx-1.5 px-1.5 py-1">
              <div className="flex items-center justify-between gap-1">
                <div className="min-w-0 flex-1">
                  <BrandSpaceSwitcher space={space} names={names} />
                </div>
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  aria-label={`Hide sidebar (${sidebarShortcutLabel})`}
                  title={`Hide sidebar (${sidebarShortcutLabel})`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-500/75 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              </div>

            <nav aria-label="Main navigation" className="space-y-5">
              {/* Primary Check-in group - always clear and prominent */}
              <div key={`${space}-${primaryNavGroup.label}`} className="space-y-1">
                <div className="px-3.5 pb-1 text-[11px] font-medium tracking-[0.06em] uppercase text-zinc-500">
                  {primaryNavGroup.label}
                </div>
                {primaryNavGroup.items.map((item) => {
                  const Icon = item.icon;
                  const active = isNavItemActive(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => sfx.tick(active ? 440 : 540)}
                      className={`relative group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 ${
                        active
                          ? "text-zinc-50"
                          : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="desktop-nav-active"
                          transition={{
                            type: "spring",
                            stiffness: 360,
                            damping: 32,
                            mass: 0.7,
                          }}
                          className="absolute inset-0 rounded-xl bg-white/[0.08]"
                        />
                      )}
                      <Icon
                        className={`relative z-10 h-[18px] w-[18px] transition-colors ${
                          active
                            ? "text-zinc-100"
                            : "text-zinc-500 group-hover:text-zinc-200"
                        }`}
                      />
                      <span className="relative z-10">{item.label}</span>
                    </Link>
                  );
                })}
              </div>

              {/* Quiet Start progressive disclosure for deeper tools */}
              {isQuietSidebar && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(520);
                    setMoreToolsOpen((v) => !v);
                  }}
                  aria-expanded={showSecondaryNav}
                  className="w-full flex items-center justify-between rounded-xl px-3.5 py-2 text-xs text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.03] transition cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
                    <span>More tools</span>
                    <span className="rounded-full bg-white/[0.05] px-1.5 py-0.5 text-[10px] tabular-nums text-zinc-400">
                      {secondaryItemCount}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      showSecondaryNav ? "rotate-180" : ""
                    }`}
                  />
                </button>
              )}

              <AnimatePresence initial={false}>
                {showSecondaryNav && (
                  <motion.div
                    initial={isQuietSidebar ? { opacity: 0, height: 0 } : false}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-5 overflow-hidden -mx-1 px-1 py-1 -my-1"
                  >
                    {secondaryNavGroups.map((group) => (
                      <div key={`${space}-${group.label}`} className="space-y-1">
                        <div className="px-3.5 pb-1 text-[11px] font-medium tracking-[0.06em] uppercase text-zinc-500">
                          {group.label}
                        </div>
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const active = isNavItemActive(item.href);

                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => sfx.tick(active ? 440 : 540)}
                              className={`relative group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 ${
                                active
                                  ? "text-zinc-50"
                                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="desktop-nav-active"
                                  transition={{
                                    type: "spring",
                                    stiffness: 360,
                                    damping: 32,
                                    mass: 0.7,
                                  }}
                                  className="absolute inset-0 rounded-xl bg-white/[0.08]"
                                />
                              )}
                              <Icon
                                className={`relative z-10 h-[18px] w-[18px] transition-colors ${
                                  active
                                    ? "text-zinc-100"
                                    : "text-zinc-500 group-hover:text-zinc-200"
                                }`}
                              />
                              <span className="relative z-10">{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    ))}

                    {isQuietSidebar && (
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(580);
                          updateOnboardingState({
                            sidebarMode: "full",
                            sidebarModeManual: true,
                          });
                        }}
                        className="px-3.5 text-[11px] text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                      >
                        Keep all visible
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </nav>
          </div>

          {/* Quiet Footer: Pause & Ground + Mac App + Open Source Link (Web) + Vault + Controls */}
          <div className="space-y-1 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={() => {
                sfx.tick(480);
                setPauseOpen(true);
              }}
              title="60-second breathing reset & calm scripts (Cmd+Shift+G)"
              className="w-full flex items-center justify-between rounded-xl border border-emerald-400/20 bg-emerald-500/[0.07] hover:bg-emerald-500/[0.13] px-3 py-2 text-xs text-emerald-200 transition cursor-pointer mb-1.5"
            >
              <span className="flex items-center gap-2 font-medium">
                <Wind className="h-3.5 w-3.5 text-emerald-300" />
                Pause &amp; Ground
              </span>
              <span className="text-[11px] text-emerald-300/75">60s</span>
            </button>
            {webMode && (
              <>
                <a
                  href="https://github.com/tehjawn/lovemyself/releases/latest/download/LoveMyself-macOS.dmg"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl px-3 py-1.5 text-xs text-emerald-400/90 hover:bg-white/[0.03] hover:text-emerald-300 transition-colors"
                  title="Install LoveMyself as a native macOS Dock & Menu Bar app with native notifications"
                >
                  <span className="inline-flex items-center gap-2">
                    <Download className="h-3.5 w-3.5" />
                    Mac App (.dmg)
                  </span>
                </a>
                <a
                  href="https://github.com/tehjawn/lovemyself"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl px-3 py-1.5 text-xs text-zinc-500 hover:bg-white/[0.03] hover:text-zinc-200 transition-colors"
                  title="Host locally on your Mac for neural Voice Guide, whisper.cpp, and Ollama AI"
                >
                  <span>Run Locally (GitHub)</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </>
            )}
            {!webMode && updateCount > 0 && (
              <Link
                href="/vault#updates"
                onClick={() => sfx.tick(560)}
                title="A newer version is ready on GitHub - open Settings to restart and update"
                className="flex items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.14] px-3 py-1.5 text-xs text-emerald-200 transition-colors mb-1"
              >
                <span className="flex items-center gap-2 font-medium">
                  <RotateCcw className="h-3.5 w-3.5 text-emerald-300" />
                  Restart to update
                </span>
                <span className="font-mono text-[10px] text-emerald-300/90">
                  {updateCount} new
                </span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                sfx.tick(520);
                setPaletteOpen(true);
              }}
              title="Quick search & actions (Cmd/Ctrl + K)"
              className="w-full flex items-center justify-between rounded-xl px-3 py-1.5 text-xs text-zinc-500 hover:bg-white/[0.03] hover:text-zinc-200 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                Search
              </span>
              <kbd className="font-mono text-[10px] text-zinc-500/80">
                {isMac ? "⌘K" : "Ctrl K"}
              </kbd>
            </button>
            <Link
              href="/appendix"
              onClick={() => sfx.tick(500)}
              className={`flex items-center justify-between rounded-xl px-3 py-1.5 text-xs transition-colors ${
                pathname.startsWith("/appendix")
                  ? "bg-white/[0.07] text-zinc-100"
                  : "text-zinc-500 hover:bg-white/[0.03] hover:text-zinc-200"
              }`}
              title="Pocket glossary of concepts, lenses, and app cues"
            >
              <span className="flex items-center gap-2">
                <BookMarked className="h-3.5 w-3.5" />
                Appendix
              </span>
            </Link>
            <Link
              href="/vault"
              onClick={() => sfx.tick(500)}
              className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
                pathname.startsWith("/vault")
                  ? "bg-white/[0.07] text-zinc-100"
                  : "text-zinc-500 hover:bg-white/[0.03] hover:text-zinc-200"
              }`}
              title={
                allLocalReady
                  ? "100% Offline: SQLite, Ollama (qwen2.5:14b), and whisper.cpp ready"
                  : "Open Privacy & Settings"
              }
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Settings
              </span>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  allLocalReady
                    ? "bg-emerald-400"
                    : health
                      ? "bg-amber-400"
                      : "bg-zinc-600"
                }`}
              />
            </Link>

            <div className="flex items-center justify-between gap-2 px-2 py-1 text-[11px] text-zinc-500">
              {webMode ? (
                <span className="flex items-center gap-1.5 pl-1 whitespace-nowrap shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-emerald-400/90" />
                  On-device
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(520);
                    setTroubleshootOpen(true);
                  }}
                  title="Local server status & offline troubleshooting"
                  className={`flex items-center gap-1.5 pl-1 pr-1.5 py-0.5 rounded-lg whitespace-nowrap shrink-0 transition cursor-pointer hover:bg-white/[0.05] ${
                    serverOffline ? "text-amber-300" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      serverOffline
                        ? "bg-amber-400 animate-pulse"
                        : allLocalReady
                          ? "bg-emerald-400/90"
                          : "bg-zinc-500"
                    }`}
                  />
                  {serverOffline
                    ? offlineState.pendingCount > 0
                      ? `Offline · ${offlineState.pendingCount}`
                      : "Local · Paused"
                    : allLocalReady
                      ? "Local · Ready"
                      : "Local · Offline"}
                </button>
              )}

              <div className="flex items-center gap-0.5 shrink-0">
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
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                  aria-label={
                    theme === "dark"
                      ? "Switch to warm light theme"
                      : "Switch to warm dark theme"
                  }
                  title={theme === "dark" ? "Switch to Warm Linen (Light)" : "Switch to Cozy Umber (Dark)"}
                >
                  {theme === "dark" ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </button>
                <RemindersControl align="left" />
                <AudioSanctuaryControl align="left" />
              </div>
            </div>
          </div>
          </aside>
        </div>

        {/* Invisible Left-Edge Hover Hotspot when Desktop Sidebar is Hidden */}
        {sidebarCollapsed && (
          <div
            aria-hidden
            onPointerEnter={schedulePeekOpen}
            onPointerLeave={schedulePeekClose}
            className="hidden lg:block fixed inset-y-0 left-0 w-4 z-40"
          />
        )}

        {/* Whisper-subtle Floating Expand Button when Desktop Sidebar is Hidden */}
        <AnimatePresence>
          {sidebarCollapsed && !sidebarPeekOpen && (
            <motion.button
              type="button"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={toggleSidebarCollapsed}
              onPointerEnter={schedulePeekOpen}
              onPointerLeave={schedulePeekClose}
              aria-label={`Show sidebar (${sidebarShortcutLabel})`}
              title={`Show sidebar (${sidebarShortcutLabel}) - or hover left edge to peek`}
              className="hidden lg:inline-flex fixed top-4 left-3.5 z-40 h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/85 backdrop-blur-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] hover:border-[var(--border-strong)] shadow-sm transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Compact Floating Hover-Reveal Sidebar (Figma/Arc-style gentle edge peek) */}
        <AnimatePresence>
          {sidebarCollapsed && sidebarPeekOpen && (
            <motion.aside
              aria-label="Quick navigation sidebar"
              initial={{ opacity: 0, x: -16, scale: 0.985 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -14, scale: 0.985 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onPointerEnter={keepPeekAlive}
              onPointerLeave={schedulePeekClose}
              className="hidden lg:flex fixed top-3.5 bottom-3.5 left-3 z-50 w-[228px] max-h-[calc(100vh-1.75rem)] flex-col justify-between rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-sidebar)]/95 backdrop-blur-2xl px-3.5 py-4 shadow-[0_22px_56px_-14px_rgba(0,0,0,0.48)]"
            >
              <div className="space-y-4 overflow-y-auto -mx-1 px-1 py-0.5 flex-1 min-h-0">
                {/* Compact Header: Space Switcher + Pin Open */}
                <div className="flex items-center justify-between gap-1">
                  <div className="min-w-0 flex-1">
                    <BrandSpaceSwitcher
                      space={space}
                      names={names}
                      compact
                      onOpenChange={handlePeekSwitcherOpenChange}
                      onSelectComplete={closePeekImmediately}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={toggleSidebarCollapsed}
                    aria-label={`Pin sidebar open (${sidebarShortcutLabel})`}
                    title={`Pin sidebar open (${sidebarShortcutLabel})`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] transition cursor-pointer"
                  >
                    <PanelLeftOpen className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Compact Navigation Links */}
                <nav aria-label="Floating navigation" className="space-y-3.5">
                  <div className="space-y-0.5">
                    <div className="px-2.5 pb-0.5 text-[10px] font-medium tracking-[0.06em] uppercase text-zinc-500">
                      {primaryNavGroup.label}
                    </div>
                    {primaryNavGroup.items.map((item) => {
                      const Icon = item.icon;
                      const active = isNavItemActive(item.href);
                      return (
                        <Link
                          key={`peek-${item.href}`}
                          href={item.href}
                          onClick={() => {
                            sfx.tick(active ? 440 : 540);
                            closePeekImmediately();
                          }}
                          className={`flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? "bg-white/[0.08] text-zinc-50"
                              : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? "text-zinc-100" : "text-zinc-500"
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>

                  {isQuietSidebar && (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.tick(520);
                        setMoreToolsOpen((v) => !v);
                      }}
                      aria-expanded={showSecondaryNav}
                      className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04] transition cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="h-3 w-3 text-zinc-500" />
                        <span>More tools</span>
                      </span>
                      <ChevronDown
                        className={`h-3 w-3 transition-transform duration-200 ${
                          showSecondaryNav ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  )}

                  {showSecondaryNav &&
                    secondaryNavGroups.map((group) => (
                      <div key={`peek-${space}-${group.label}`} className="space-y-0.5">
                        <div className="px-2.5 pb-0.5 text-[10px] font-medium tracking-[0.06em] uppercase text-zinc-500">
                          {group.label}
                        </div>
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const active = isNavItemActive(item.href);
                          return (
                            <Link
                              key={`peek-${item.href}`}
                              href={item.href}
                              onClick={() => {
                                sfx.tick(active ? 440 : 540);
                                closePeekImmediately();
                              }}
                              className={`flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                active
                                  ? "bg-white/[0.08] text-zinc-50"
                                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                              }`}
                            >
                              <Icon
                                className={`h-4 w-4 shrink-0 ${
                                  active ? "text-zinc-100" : "text-zinc-500"
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    ))}
                </nav>
              </div>

              {/* Compact Utility Footer */}
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(480);
                    closePeekImmediately();
                    setPauseOpen(true);
                  }}
                  title="60-second breathing reset & calm scripts (Cmd+Shift+G)"
                  className="w-full flex items-center justify-between rounded-xl border border-emerald-400/20 bg-emerald-500/[0.07] hover:bg-emerald-500/[0.13] px-2.5 py-1.5 text-xs text-emerald-200 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Wind className="h-3.5 w-3.5 text-emerald-300" />
                    Pause &amp; Ground
                  </span>
                  <span className="text-[10px] text-emerald-300/75">60s</span>
                </button>

                <div className="flex items-center justify-between gap-1 px-0.5">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        sfx.tick(520);
                        closePeekImmediately();
                        setPaletteOpen(true);
                      }}
                      title={`Search (${isMac ? "⌘K" : "Ctrl+K"})`}
                      aria-label="Open quick search"
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </button>
                    <Link
                      href="/appendix"
                      onClick={() => {
                        sfx.tick(500);
                        closePeekImmediately();
                      }}
                      title="Appendix & glossary"
                      aria-label="Open Appendix"
                      className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                        pathname.startsWith("/appendix")
                          ? "bg-white/[0.08] text-zinc-100"
                          : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                      }`}
                    >
                      <BookMarked className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href="/vault"
                      onClick={() => {
                        sfx.tick(500);
                        closePeekImmediately();
                      }}
                      title="Settings & privacy"
                      aria-label="Open Settings"
                      className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
                        pathname.startsWith("/vault")
                          ? "bg-white/[0.08] text-zinc-100"
                          : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      {!webMode && updateCount > 0 && (
                        <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      )}
                    </Link>
                  </div>

                  <div className="flex items-center gap-0.5">
                    {lockConfig?.enabled && (
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(440);
                          closePeekImmediately();
                          lockSessionNow();
                        }}
                        title="Lock space now (Cmd+Shift+L)"
                        aria-label="Lock space now"
                        className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                      >
                        <Lock className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={toggleTheme}
                      title={
                        theme === "dark"
                          ? "Switch to Warm Linen (Light)"
                          : "Switch to Cozy Umber (Dark)"
                      }
                      aria-label="Toggle theme"
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                    >
                      {theme === "dark" ? (
                        <Sun className="h-3.5 w-3.5" />
                      ) : (
                        <Moon className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Main Content Canvas */}
        <main
          className={`relative z-10 flex-1 min-w-0 ${
            isTalkRoute
              ? "h-[100dvh] flex flex-col overflow-hidden"
              : "pb-12 md:pb-16"
          }`}
        >
          <header className="flex lg:hidden shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/95 backdrop-blur-xl px-3 py-2.5 sticky top-0 z-30">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(true);
                  sfx.tick(540);
                }}
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07] transition cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0 flex-1">
                <BrandSpaceSwitcher space={space} names={names} compact />
              </div>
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
                onClick={toggleTheme}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                aria-label="Toggle light or dark theme"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <RemindersControl align="right" />
              <AudioSanctuaryControl align="right" />
            </div>
          </header>

          <OfflineBanner
            troubleshootOpen={troubleshootOpen}
            onCloseTroubleshoot={() => setTroubleshootOpen(false)}
            onOpenTroubleshoot={() => setTroubleshootOpen(true)}
          />

          <RouteContentFrame
            pathname={pathname}
            isTalkRoute={isTalkRoute}
            sidebarCollapsed={sidebarCollapsed}
          >
            {children}
          </RouteContentFrame>
        </main>
      </div>

      {/* Mobile Slide-Over Hamburger Navigation Drawer */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {mobileMenuOpen && (
              <div className="fixed inset-0 z-[95] lg:hidden">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    sfx.tick(440);
                  }}
                  className="fixed inset-0 bg-black/55 backdrop-blur-sm"
                />

                <motion.aside
                  initial={{ x: "-100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "-100%" }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed inset-y-0 left-0 flex w-[82vw] max-w-[300px] flex-col justify-between border-r border-[var(--border-strong)] bg-[var(--bg-sidebar)] px-5 py-6 shadow-2xl"
                >
                  <div className="space-y-6 overflow-y-auto -mx-1.5 px-1.5 py-1">
                    {/* Drawer Header */}
                    <div className="flex items-center justify-between px-1">
                      <BrandSpaceSwitcher
                        space={space}
                        names={names}
                        compact
                        onSelectComplete={() => setMobileMenuOpen(false)}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          sfx.tick(440);
                        }}
                        aria-label="Close navigation menu"
                        className="rounded-xl p-2 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                      >
                        <X className="h-4.5 w-4.5" />
                      </button>
                    </div>

                    {/* Grouped Spacious Navigation Links */}
                    <nav aria-label="Mobile navigation" className="space-y-5">
                      <div key={`m-${space}-${primaryNavGroup.label}`} className="space-y-1">
                        <div className="px-4 pb-1 text-[11px] font-medium tracking-[0.06em] uppercase text-zinc-500">
                          {primaryNavGroup.label}
                        </div>
                        {primaryNavGroup.items.map((item) => {
                          const Icon = item.icon;
                          const active = isNavItemActive(item.href);

                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => {
                                setMobileMenuOpen(false);
                                sfx.tick(active ? 440 : 540);
                              }}
                              className={`flex items-center gap-3.5 rounded-2xl px-4 py-3 text-sm font-medium transition-colors ${
                                active
                                  ? "bg-white/[0.08] text-zinc-50"
                                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                              }`}
                            >
                              <Icon
                                className={`h-[18px] w-[18px] shrink-0 ${
                                  active ? "text-zinc-100" : "text-zinc-500"
                                }`}
                              />
                              <span>{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>

                      {isQuietSidebar && (
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(520);
                            setMoreToolsOpen((v) => !v);
                          }}
                          aria-expanded={showSecondaryNav}
                          className="w-full flex items-center justify-between rounded-2xl px-4 py-2.5 text-xs text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.03] transition cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
                            <span>More tools</span>
                            <span className="rounded-full bg-white/[0.05] px-1.5 py-0.5 text-[10px] tabular-nums text-zinc-400">
                              {secondaryItemCount}
                            </span>
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform duration-200 ${
                              showSecondaryNav ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      )}

                      {showSecondaryNav && (
                        <div className="space-y-5">
                          {secondaryNavGroups.map((group) => (
                            <div key={`m-${space}-${group.label}`} className="space-y-1">
                              <div className="px-4 pb-1 text-[11px] font-medium tracking-[0.06em] uppercase text-zinc-500">
                                {group.label}
                              </div>
                              {group.items.map((item) => {
                                const Icon = item.icon;
                                const active = isNavItemActive(item.href);

                                return (
                                  <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => {
                                      setMobileMenuOpen(false);
                                      sfx.tick(active ? 440 : 540);
                                    }}
                                    className={`flex items-center gap-3.5 rounded-2xl px-4 py-3 text-sm font-medium transition-colors ${
                                      active
                                        ? "bg-white/[0.08] text-zinc-50"
                                        : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                                    }`}
                                  >
                                    <Icon
                                      className={`h-[18px] w-[18px] shrink-0 ${
                                        active ? "text-zinc-100" : "text-zinc-500"
                                      }`}
                                    />
                                    <span>{item.label}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          ))}

                          {isQuietSidebar && (
                            <button
                              type="button"
                              onClick={() => {
                                sfx.tick(580);
                                updateOnboardingState({
                                  sidebarMode: "full",
                                  sidebarModeManual: true,
                                });
                              }}
                              className="px-4 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                            >
                              Keep all visible
                            </button>
                          )}
                        </div>
                      )}
                    </nav>
                  </div>

                  {/* Drawer Footer: Pause & Ground + Settings + Mac App / GitHub + Privacy Status */}
                  <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setPauseOpen(true);
                        sfx.tick(480);
                      }}
                      className="w-full flex items-center justify-between rounded-xl border border-emerald-400/20 bg-emerald-500/[0.08] px-3.5 py-2.5 text-sm font-medium text-emerald-200 hover:bg-emerald-500/[0.14] transition cursor-pointer mb-1"
                    >
                      <span className="flex items-center gap-2.5">
                        <Wind className="h-4 w-4 text-emerald-300" />
                        Pause &amp; Ground
                      </span>
                      <span className="text-xs text-emerald-300/80">60s</span>
                    </button>
                    {webMode && (
                      <>
                        <a
                          href="https://github.com/tehjawn/lovemyself/releases/latest/download/LoveMyself-macOS.dmg"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs text-emerald-400/90 hover:bg-white/[0.04] transition"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Mac App (.dmg)
                        </a>
                        <a
                          href="https://github.com/tehjawn/lovemyself"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between rounded-xl px-3.5 py-2 text-xs text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200 transition"
                        >
                          <span>Run Locally (GitHub)</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      </>
                    )}

                    {!webMode && updateCount > 0 && (
                      <Link
                        href="/vault#updates"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          sfx.tick(560);
                        }}
                        className="flex items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/[0.14] transition"
                      >
                        <span className="flex items-center gap-2">
                          <RotateCcw className="h-3.5 w-3.5 text-emerald-300" />
                          Restart to update
                        </span>
                        <span className="font-mono text-[10px] text-emerald-300/90">
                          {updateCount} new
                        </span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        sfx.tick(520);
                        setTimeout(() => setPaletteOpen(true), 80);
                      }}
                      className="w-full flex items-center justify-between rounded-xl px-3.5 py-2 text-xs text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200 transition cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Search className="h-3.5 w-3.5" />
                        Search
                      </span>
                      <kbd className="font-mono text-[10px] text-zinc-500/80">
                        {isMac ? "⌘K" : "Ctrl K"}
                      </kbd>
                    </button>

                    <Link
                      href="/appendix"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        sfx.tick(500);
                      }}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs transition ${
                        pathname.startsWith("/appendix")
                          ? "bg-white/[0.08] text-zinc-100"
                          : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <BookMarked className="h-3.5 w-3.5" />
                        Appendix
                      </span>
                    </Link>

                    <Link
                      href="/vault"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        sfx.tick(500);
                      }}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm transition ${
                        pathname.startsWith("/vault")
                          ? "bg-white/[0.08] text-zinc-100"
                          : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <SlidersHorizontal className="h-4 w-4" />
                        Settings
                      </span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          allLocalReady
                            ? "bg-emerald-400"
                            : health
                              ? "bg-amber-400"
                              : "bg-zinc-600"
                        }`}
                      />
                    </Link>

                    {webMode ? (
                      <div className="flex items-center gap-1.5 px-3.5 pt-1 text-[11px] text-zinc-500">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/90" />
                        Private · On-device
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setTroubleshootOpen(true);
                          sfx.tick(520);
                        }}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] rounded-xl transition cursor-pointer hover:bg-white/[0.04] ${
                          serverOffline ? "text-amber-300" : "text-zinc-500"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            serverOffline
                              ? "bg-amber-400 animate-pulse"
                              : allLocalReady
                                ? "bg-emerald-400/90"
                                : "bg-zinc-500"
                          }`}
                        />
                        {serverOffline
                          ? offlineState.pendingCount > 0
                            ? `Offline · ${offlineState.pendingCount} pending`
                            : "Local · Paused (Troubleshoot)"
                          : allLocalReady
                            ? "Local · Ready"
                            : "Local · Offline"}
                      </button>
                    )}
                  </div>
                </motion.aside>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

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
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={toggleSidebarCollapsed}
          isMac={isMac}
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
