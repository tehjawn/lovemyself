"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Compass,
  Dumbbell,
  Feather,
  Flower2,
  HeartHandshake,
  LayoutGrid,
  ListChecks,
  Lock,
  MessageCircleHeart,
  Moon,
  PanelLeft,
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
import {
  BrandSpaceSwitcher,
  MyselfLogoMark,
  OurselvesVennMark,
} from "@/components/BrandSpaceSwitcher";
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
  isOurselvesHidden,
  saveCachedCouplesSpaces,
  savePersonalNames,
  setActiveCouplesSpaceId,
  setActiveSpace,
  setOurselvesHidden,
  subscribeActiveSpace,
  subscribeOurselvesHidden,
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
import {
  EASE_PEACE,
  EASE_SILK,
  SPRING_INDICATOR,
  SPRING_PILL,
  TRANSITION_BACKDROP,
  TRANSITION_PAGE,
  TRANSITION_TOOLTIP,
} from "@/lib/motion";
import {
  subscribeStorageWarnings,
} from "@/lib/storageHealth";
import { sfx } from "@/lib/sfx";
import {
  isWebMode,
  webListAssessments,
  webListCheckIns,
  webListWins,
} from "@/lib/webStore";

type RoomId = "home" | "practice" | "keep" | "journey";
type JourneyTabId = "trends" | "canvas" | "markers" | "reviews";

const ROOM_ORDER: Record<RoomId, number> = {
  home: 0,
  practice: 1,
  keep: 2,
  journey: 3,
};

interface RoomPageItem {
  href: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  journeyTab?: JourneyTabId;
}

interface NavRoom {
  id: RoomId;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  items: RoomPageItem[];
}

const MYSELF_ROOMS: NavRoom[] = [
  {
    id: "home",
    label: "Home",
    href: "/",
    icon: LayoutGrid,
    items: [
      { href: "/", label: "Summary", hint: "Overview & focus", icon: LayoutGrid },
      { href: "/check-in", label: "Today", hint: "20s pulse & reflect", icon: PlusCircle },
      { href: "/assessment", label: "Self-Check", hint: "6 core strengths", icon: ClipboardCheck },
    ],
  },
  {
    id: "practice",
    label: "Practice",
    href: "/talk",
    icon: MessageCircleHeart,
    items: [
      { href: "/talk", label: "Talk", hint: "Reflect or rehearse", icon: MessageCircleHeart },
      { href: "/practice", label: "Practice", hint: "1-min skill reps", icon: Dumbbell },
    ],
  },
  {
    id: "keep",
    label: "Keep",
    href: "/patterns",
    icon: BookOpen,
    items: [
      { href: "/patterns", label: "Patterns", hint: "Loops to untangle", icon: Feather },
      { href: "/wins", label: "Small Wins", hint: "Proud moments", icon: Flower2 },
      { href: "/epiphanies", label: "Epiphanies", hint: "Notes & library", icon: BookOpen },
    ],
  },
  {
    id: "journey",
    label: "Journey",
    href: "/insights",
    icon: BarChart3,
    items: [
      {
        href: "/insights",
        label: "Charts",
        hint: "Growth trends",
        icon: BarChart3,
        journeyTab: "trends",
      },
      {
        href: "/insights?tab=canvas",
        label: "Mind Canvas",
        hint: "Visual mind map",
        icon: Compass,
        journeyTab: "canvas",
      },
      {
        href: "/insights?tab=markers",
        label: "20 Markers",
        hint: "Maturity signs",
        icon: ListChecks,
        journeyTab: "markers",
      },
      {
        href: "/insights?tab=reviews",
        label: "Reflections",
        hint: "Pattern reviews",
        icon: Sparkles,
        journeyTab: "reviews",
      },
    ],
  },
];

const OURSELVES_ROOMS: NavRoom[] = [
  {
    id: "home",
    label: "Home",
    href: "/us",
    icon: LayoutGrid,
    items: [
      { href: "/us", label: "Our Summary", hint: "Shared harmony", icon: LayoutGrid },
      { href: "/us/today", label: "Together", hint: "Couples pulse", icon: PlusCircle },
      { href: "/us/check-in", label: "Self-Check", hint: "6 shared pillars", icon: ClipboardCheck },
    ],
  },
  {
    id: "practice",
    label: "Practice",
    href: "/us/talk",
    icon: MessageCircleHeart,
    items: [
      { href: "/us/talk", label: "Couples Talk", hint: "Shared reflection", icon: MessageCircleHeart },
      { href: "/us/practice", label: "Repair Practice", hint: "1-min repair reps", icon: HeartHandshake },
    ],
  },
  {
    id: "keep",
    label: "Keep",
    href: "/us/loops",
    icon: Sparkles,
    items: [
      { href: "/us/loops", label: "Our Loops", hint: "Pause & repair cues", icon: Repeat },
      { href: "/us/appreciations", label: "Appreciations", hint: "Gratitude jar", icon: Sparkles },
    ],
  },
  {
    id: "journey",
    label: "Journey",
    href: "/us/journey",
    icon: BarChart3,
    items: [
      { href: "/us/journey", label: "Our Journey", hint: "Shared trends", icon: BarChart3 },
    ],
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

function isRoomItemActive(
  pathname: string,
  journeyTab: JourneyTabId,
  item: RoomPageItem
): boolean {
  if (item.journeyTab) {
    if (pathname.startsWith("/insights")) return journeyTab === item.journeyTab;
    if (item.journeyTab === "trends" && pathname.startsWith("/analytics")) return true;
    if (item.journeyTab === "markers" && pathname.startsWith("/markers")) return true;
    if (item.journeyTab === "reviews" && pathname.startsWith("/reviews")) return true;
    return false;
  }
  if (item.href === "/") return pathname === "/";
  if (item.href === "/us") return pathname === "/us";
  if (item.href === "/check-in") {
    return pathname.startsWith("/check-in") || pathname.startsWith("/live");
  }
  if (item.href === "/patterns") {
    return pathname.startsWith("/patterns") || pathname.startsWith("/soft-spots");
  }
  return pathname.startsWith(item.href);
}

function getMobilePageLabel(
  pathname: string,
  rooms: NavRoom[],
  journeyTab: JourneyTabId
): string {
  if (pathname.startsWith("/vault")) return "Settings";
  if (pathname.startsWith("/appendix")) return "Appendix";
  if (pathname.startsWith("/emotional-age")) return "Emotional Age";
  if (pathname.startsWith("/lenses")) return "14 Lenses";
  for (const room of rooms) {
    for (const item of room.items) {
      if (isRoomItemActive(pathname, journeyTab, item)) return item.label;
    }
  }
  return rooms[0]?.label || "Home";
}

interface HealthSummary {
  sqliteReady: boolean;
  ollama: { reachable: boolean; configuredModel: string; modelInstalled: boolean };
  whisper: { ready: boolean };
}

interface RailHoverTarget {
  key: string;
  kind: "space" | "room" | "utility";
  id: string;
  label: string;
  hint?: string;
  shortcut?: string;
  dotTone?: "myself" | "ourselves" | "emerald" | "amber" | "amber-pulse";
  centerY: number;
  left: number;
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
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={TRANSITION_PAGE}
          className="flex-1 min-h-0 flex flex-col mx-auto w-full max-w-4xl px-4 sm:px-6 md:px-10"
        >
          {children}
        </motion.div>
      ) : (
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={TRANSITION_PAGE}
          className={`mx-auto w-full max-w-6xl px-5 py-7 sm:px-6 sm:py-8 md:px-10 lg:px-12 lg:py-10 transition-[padding] duration-300 ${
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
  const [ourselvesHidden, setOurselvesHiddenState] = useState(false);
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
  const [updateKey, setUpdateKey] = useState("");
  const [seenUpdateKey, setSeenUpdateKey] = useState("");
  const [hasUnseenStorageWarning, setHasUnseenStorageWarning] = useState(false);
  const [isMac, setIsMac] = useState(true);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [onboarding, setOnboarding] = useState<OnboardingState>({
    introSeen: true,
    sidebarMode: "full",
    sidebarModeManual: false,
    sidebarCollapsed: false,
  });
  const [browsedRoomId, setBrowsedRoomId] = useState<RoomId>("home");
  const [previewedRoomId, setPreviewedRoomId] = useState<RoomId | null>(null);
  const [hoveredRailItem, setHoveredRailItem] = useState<RailHoverTarget | null>(null);
  const [roomDirection, setRoomDirection] = useState<1 | -1>(1);
  const [journeyTab, setJourneyTab] = useState<JourneyTabId>("trends");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarPeekOpen, setSidebarPeekOpen] = useState(false);
  const peekOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const themeFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const displayedRoomIdRef = useRef<RoomId>("home");
  const peekSwitcherOpenRef = useRef(false);
  const peekHoveredRef = useRef(false);
  const [mounted, setMounted] = useState(false);

  const webMode = isWebMode();

  useEffect(() => {
    installOfflineResilience();
    const unsubOffline = subscribeOfflineState(setOfflineState);
    const unsubSpace = subscribeActiveSpace(setSpace);
    const unsubHidden = subscribeOurselvesHidden(setOurselvesHiddenState);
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
    const unsubStorageWarn = subscribeStorageWarnings(() => {
      setHasUnseenStorageWarning(true);
    });
    try {
      const savedSeen = window.localStorage.getItem("lovemyself_seen_update_key_v1") || "";
      setSeenUpdateKey(savedSeen);
    } catch {
      // ignore
    }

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
    setOurselvesHiddenState(isOurselvesHidden());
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
    const needsOnboardingCheck = !initialOnboarding.introSeen;

    const applyActivityCheck = (hasActivity: boolean) => {
      if (hasActivity) {
        updateOnboardingState({ introSeen: true });
      } else if (!initialOnboarding.introSeen) {
        welcomeTimer = setTimeout(() => setWelcomeOpen(true), 980);
      }
    };

    const onOpenWelcome = () => {
      setWelcomeOpen(true);
      sfx.tick(520);
    };
    window.addEventListener("lovemyself:open-welcome", onOpenWelcome);

    const onJourneyTabChanged = (ev: Event) => {
      const next = (ev as CustomEvent<{ tab?: JourneyTabId }>).detail?.tab;
      if (
        next === "trends" ||
        next === "canvas" ||
        next === "markers" ||
        next === "reviews"
      ) {
        setJourneyTab(next);
      }
    };
    window.addEventListener("lovemyself:journey-tab-changed", onJourneyTabChanged);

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
        unsubHidden();
        unsubNames();
        unsubOnboarding();
        unsubLock();
        unsubStorageWarn();
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("lovemyself:open-welcome", onOpenWelcome);
        window.removeEventListener("lovemyself:journey-tab-changed", onJourneyTabChanged);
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

    let updateCheckTimer: ReturnType<typeof setTimeout> | null = null;
    const onUpdateInfo = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ behindCount?: number; latestCommit?: string }>
      ).detail;
      if (typeof detail?.behindCount === "number") {
        setUpdateCount(detail.behindCount);
        setUpdateKey(
          detail.behindCount > 0
            ? detail.latestCommit || `behind:${detail.behindCount}`
            : ""
        );
      }
    };
    window.addEventListener("lovemyself:update-info", onUpdateInfo);

    try {
      const cachedRaw = window.sessionStorage.getItem("lovemyself_update_check_v1");
      const cached = cachedRaw
        ? (JSON.parse(cachedRaw) as {
            checkedAt?: number;
            behindCount?: number;
            latestCommit?: string;
          })
        : null;
      const fresh = cached?.checkedAt && Date.now() - cached.checkedAt < 10 * 60 * 1000;
      if (fresh && typeof cached.behindCount === "number") {
        setUpdateCount(cached.behindCount);
        setUpdateKey(
          cached.behindCount > 0
            ? cached.latestCommit || `behind:${cached.behindCount}`
            : ""
        );
      } else {
        updateCheckTimer = setTimeout(() => {
          fetch("/api/system/update?fetch=1", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.supported && typeof d.behindCount === "number") {
                setUpdateCount(d.behindCount);
                const key =
                  d.behindCount > 0
                    ? d.latestCommit || `behind:${d.behindCount}`
                    : "";
                setUpdateKey(key);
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
      unsubHidden();
      unsubNames();
      unsubOnboarding();
      unsubLock();
      unsubStorageWarn();
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("lovemyself:open-welcome", onOpenWelcome);
      window.removeEventListener("lovemyself:journey-tab-changed", onJourneyTabChanged);
      window.removeEventListener("lovemyself:synced", onSynced);
      window.removeEventListener("lovemyself:update-info", onUpdateInfo);
      if (updateCheckTimer) clearTimeout(updateCheckTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webMode]);

  // Sync space, browsed room, and journey tab on route change
  useEffect(() => {
    const nextSpace: AppSpace = pathname.startsWith("/us")
      ? "ourselves"
      : pathname.startsWith("/vault") || pathname.startsWith("/appendix")
        ? space
        : "myself";

    if (pathname.startsWith("/us")) {
      setSpace("ourselves");
      setActiveSpace("ourselves");
    } else if (!pathname.startsWith("/vault") && !pathname.startsWith("/appendix")) {
      setSpace("myself");
      setActiveSpace("myself");
    }

    const matchedRoom = getActiveRoomId(pathname, nextSpace);
    if (matchedRoom) setBrowsedRoomId(matchedRoom);

    if (typeof window !== "undefined" && pathname.startsWith("/insights")) {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get("tab");
      if (t === "canvas" || t === "markers" || t === "reviews" || t === "trends") {
        setJourneyTab(t);
      } else {
        setJourneyTab("trends");
      }
    }

    setMobileDrawerOpen(false);
    if (peekOpenTimerRef.current) clearTimeout(peekOpenTimerRef.current);
    if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
    if (tooltipHideTimerRef.current) clearTimeout(tooltipHideTimerRef.current);
    if (previewOpenTimerRef.current) clearTimeout(previewOpenTimerRef.current);
    if (previewResetTimerRef.current) clearTimeout(previewResetTimerRef.current);
    setHoveredRailItem(null);
    setPreviewedRoomId(null);
    peekHoveredRef.current = false;
    setSidebarPeekOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Clear unseen Settings indicators once the user visits Settings
  useEffect(() => {
    if (!pathname.startsWith("/vault")) return;
    setHasUnseenStorageWarning(false);
    if (updateKey && updateKey !== seenUpdateKey) {
      setSeenUpdateKey(updateKey);
      try {
        window.localStorage.setItem("lovemyself_seen_update_key_v1", updateKey);
      } catch {
        // ignore
      }
    }
  }, [pathname, updateKey, seenUpdateKey]);

  // Lock background scroll & close mobile dual-rail drawer on Escape
  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileDrawerOpen]);

  // Dismiss hover peek when docked sidebar expands or Escape is pressed
  useEffect(() => {
    if (!onboarding.sidebarCollapsed) {
      if (peekOpenTimerRef.current) clearTimeout(peekOpenTimerRef.current);
      if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
      peekHoveredRef.current = false;
      setSidebarPeekOpen(false);
      return;
    }
    if (!sidebarPeekOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarPeekOpen(false);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onboarding.sidebarCollapsed, sidebarPeekOpen]);

  useEffect(() => {
    return () => {
      if (peekOpenTimerRef.current) clearTimeout(peekOpenTimerRef.current);
      if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
      if (tooltipHideTimerRef.current) clearTimeout(tooltipHideTimerRef.current);
      if (previewOpenTimerRef.current) clearTimeout(previewOpenTimerRef.current);
      if (previewResetTimerRef.current) clearTimeout(previewResetTimerRef.current);
      if (themeFallbackTimerRef.current) clearTimeout(themeFallbackTimerRef.current);
    };
  }, []);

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

  // Global shortcuts: Cmd/Ctrl + B (Toggle dual-rail), Cmd/Ctrl + K (Search), Cmd/Ctrl + Shift + G (Pause), Cmd/Ctrl + Shift + L (Lock)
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
          setMobileDrawerOpen((prev) => {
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

  const clearRailHoverTimers = () => {
    if (tooltipHideTimerRef.current) {
      clearTimeout(tooltipHideTimerRef.current);
      tooltipHideTimerRef.current = null;
    }
    if (previewOpenTimerRef.current) {
      clearTimeout(previewOpenTimerRef.current);
      previewOpenTimerRef.current = null;
    }
    if (previewResetTimerRef.current) {
      clearTimeout(previewResetTimerRef.current);
      previewResetTimerRef.current = null;
    }
  };

  const clearRailHoverImmediately = () => {
    clearRailHoverTimers();
    setHoveredRailItem(null);
    setPreviewedRoomId(null);
  };

  const closePeekImmediately = () => {
    clearPeekTimers();
    clearRailHoverImmediately();
    peekSwitcherOpenRef.current = false;
    peekHoveredRef.current = false;
    setSidebarPeekOpen(false);
  };

  const schedulePeekOpen = (e?: React.PointerEvent | React.MouseEvent) => {
    if (!onboarding.sidebarCollapsed) return;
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
    clearRailHoverImmediately();
    peekHoveredRef.current = false;
    setSidebarPeekOpen(false);
    updateOnboardingState({ sidebarCollapsed: next });
    sfx.tick(next ? 440 : 560);
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    const applyThemeDom = () => {
      document.documentElement.setAttribute("data-theme", next);
      try {
        window.localStorage.setItem("mirror_theme", next);
      } catch {
        // ignore
      }
      flushSync(() => {
        setTheme(next);
        setHoveredRailItem((prev) =>
          prev?.id === "theme"
            ? {
                ...prev,
                label: next === "dark" ? "Warm Linen" : "Cozy Umber",
                hint:
                  next === "dark"
                    ? "Switch to light theme"
                    : "Switch to dark theme",
              }
            : prev
        );
      });
    };

    sfx.tick(next === "light" ? 640 : 460);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (typeof document === "undefined" || prefersReducedMotion) {
      applyThemeDom();
      return;
    }

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };

    if (typeof docWithVT.startViewTransition === "function") {
      const dir = next === "light" ? "to-light" : "to-dark";
      document.documentElement.setAttribute("data-theme-transition", dir);
      try {
        const vt = docWithVT.startViewTransition(() => {
          applyThemeDom();
        });
        vt.finished
          .catch(() => {})
          .finally(() => {
            if (document.documentElement.getAttribute("data-theme-transition") === dir) {
              document.documentElement.removeAttribute("data-theme-transition");
            }
          });
        return;
      } catch {
        document.documentElement.removeAttribute("data-theme-transition");
      }
    }

    // Graceful CSS crossfade fallback for browsers without View Transitions
    if (themeFallbackTimerRef.current) clearTimeout(themeFallbackTimerRef.current);
    document.documentElement.setAttribute("data-theme-fallback", "true");
    applyThemeDom();
    themeFallbackTimerRef.current = setTimeout(() => {
      themeFallbackTimerRef.current = null;
      document.documentElement.removeAttribute("data-theme-fallback");
    }, 560);
  };

  const triggerSpaceSwitch = (target: AppSpace) => {
    if (target === space) {
      sfx.tick(460);
      setBrowsedRoomId("home");
      return;
    }
    setMobileDrawerOpen(false);
    closePeekImmediately();
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion || typeof window === "undefined") {
      setActiveSpace(target);
      sfx.spaceShift(target);
      router.push(target === "ourselves" ? "/us" : "/");
      return;
    }
    window.dispatchEvent(
      new CustomEvent("lovemyself:space-transition", { detail: { to: target } })
    );
  };

  const handleRoomIconClick = (room: NavRoom, isMobileDrawer = false) => {
    if (previewOpenTimerRef.current) {
      clearTimeout(previewOpenTimerRef.current);
      previewOpenTimerRef.current = null;
    }
    if (previewResetTimerRef.current) {
      clearTimeout(previewResetTimerRef.current);
      previewResetTimerRef.current = null;
    }
    const alreadyCommitted = browsedRoomId === room.id;
    const alreadyVisible = displayedRoomIdRef.current === room.id;
    if (!alreadyCommitted) {
      if (!alreadyVisible) {
        setRoomDirection(
          ROOM_ORDER[room.id] >= ROOM_ORDER[displayedRoomIdRef.current] ? 1 : -1
        );
      }
      setBrowsedRoomId(room.id);
    }
    setPreviewedRoomId(null);
    if (room.items.length === 1 || (alreadyCommitted && activeRoomId !== room.id)) {
      sfx.tick(540);
      router.push(room.href);
      if (isMobileDrawer) setMobileDrawerOpen(false);
      else closePeekImmediately();
    } else {
      sfx.tick(490);
    }
  };

  const handleRoomItemClick = (
    e: React.MouseEvent,
    item: RoomPageItem,
    roomId: RoomId,
    isMobileDrawer = false
  ) => {
    const active = isRoomItemActive(pathname, journeyTab, item);
    sfx.tick(active ? 440 : 540);
    setBrowsedRoomId(roomId);
    clearRailHoverImmediately();
    if (item.journeyTab && pathname.startsWith("/insights")) {
      e.preventDefault();
      setJourneyTab(item.journeyTab);
      window.dispatchEvent(
        new CustomEvent("lovemyself:journey-tab", {
          detail: { tab: item.journeyTab },
        })
      );
    }
    if (isMobileDrawer) setMobileDrawerOpen(false);
    else closePeekImmediately();
  };

  const handleRailItemEnter = (
    el: HTMLElement,
    target: Omit<RailHoverTarget, "centerY" | "left">,
    isMobile: boolean
  ) => {
    if (isMobile) return;
    if (tooltipHideTimerRef.current) {
      clearTimeout(tooltipHideTimerRef.current);
      tooltipHideTimerRef.current = null;
    }
    if (previewResetTimerRef.current) {
      clearTimeout(previewResetTimerRef.current);
      previewResetTimerRef.current = null;
    }

    const rect = el.getBoundingClientRect();
    setHoveredRailItem({
      ...target,
      centerY: rect.top + rect.height / 2,
      left: rect.right + 12,
    });

    if (target.kind === "room") {
      const targetRoom = target.id as RoomId;
      if (previewOpenTimerRef.current) {
        clearTimeout(previewOpenTimerRef.current);
        previewOpenTimerRef.current = null;
      }
      if (targetRoom === displayedRoomIdRef.current) return;
      const delay = previewedRoomId !== null ? 55 : 105;
      previewOpenTimerRef.current = setTimeout(() => {
        previewOpenTimerRef.current = null;
        setRoomDirection(
          ROOM_ORDER[targetRoom] >= ROOM_ORDER[displayedRoomIdRef.current] ? 1 : -1
        );
        setPreviewedRoomId(targetRoom);
      }, delay);
    } else {
      if (previewOpenTimerRef.current) {
        clearTimeout(previewOpenTimerRef.current);
        previewOpenTimerRef.current = null;
      }
      if (previewedRoomId !== null) {
        previewResetTimerRef.current = setTimeout(() => {
          previewResetTimerRef.current = null;
          setRoomDirection(
            ROOM_ORDER[browsedRoomId] >= ROOM_ORDER[displayedRoomIdRef.current] ? 1 : -1
          );
          setPreviewedRoomId(null);
        }, 220);
      }
    }
  };

  const handleRailItemLeave = (isMobile: boolean) => {
    if (isMobile) return;
    if (previewOpenTimerRef.current) {
      clearTimeout(previewOpenTimerRef.current);
      previewOpenTimerRef.current = null;
    }
    if (tooltipHideTimerRef.current) clearTimeout(tooltipHideTimerRef.current);
    tooltipHideTimerRef.current = setTimeout(() => {
      tooltipHideTimerRef.current = null;
      setHoveredRailItem(null);
    }, 90);
  };

  const handleDualRailEnter = (isMobile: boolean) => {
    if (isMobile) return;
    if (previewResetTimerRef.current) {
      clearTimeout(previewResetTimerRef.current);
      previewResetTimerRef.current = null;
    }
  };

  const handleDualRailLeave = (isMobile: boolean) => {
    if (isMobile) return;
    if (previewOpenTimerRef.current) {
      clearTimeout(previewOpenTimerRef.current);
      previewOpenTimerRef.current = null;
    }
    if (tooltipHideTimerRef.current) clearTimeout(tooltipHideTimerRef.current);
    tooltipHideTimerRef.current = setTimeout(() => {
      tooltipHideTimerRef.current = null;
      setHoveredRailItem(null);
    }, 80);
    if (previewedRoomId !== null) {
      if (previewResetTimerRef.current) clearTimeout(previewResetTimerRef.current);
      previewResetTimerRef.current = setTimeout(() => {
        previewResetTimerRef.current = null;
        setRoomDirection(
          ROOM_ORDER[browsedRoomId] >= ROOM_ORDER[displayedRoomIdRef.current] ? 1 : -1
        );
        setPreviewedRoomId(null);
      }, 240);
    }
  };

  const handleRail2Enter = (isMobile: boolean) => {
    if (isMobile) return;
    if (previewResetTimerRef.current) {
      clearTimeout(previewResetTimerRef.current);
      previewResetTimerRef.current = null;
    }
    if (tooltipHideTimerRef.current) clearTimeout(tooltipHideTimerRef.current);
    tooltipHideTimerRef.current = setTimeout(() => {
      tooltipHideTimerRef.current = null;
      setHoveredRailItem(null);
    }, 65);
  };

  const serverOffline = !webMode && offlineState.status === "offline";
  const allLocalReady = Boolean(
    !serverOffline &&
      health?.sqliteReady &&
      health?.ollama.reachable &&
      health?.ollama.modelInstalled &&
      health?.whisper.ready
  );
  const hasUnseenUpdate = Boolean(
    !webMode && !serverOffline && updateCount > 0 && updateKey && updateKey !== seenUpdateKey
  );
  const settingsDotTone: "amber-pulse" | "amber" | "emerald" | null = serverOffline
    ? "amber-pulse"
    : hasUnseenStorageWarning
      ? "amber"
      : hasUnseenUpdate
        ? "emerald"
        : null;
  const settingsTitle = serverOffline
    ? "Settings & Privacy (local server paused)"
    : hasUnseenStorageWarning
      ? "Settings & Privacy (storage needs a quick look)"
      : hasUnseenUpdate
        ? `Settings & Privacy (${updateCount} update${updateCount === 1 ? "" : "s"} available)`
        : "Settings & Privacy";

  const isTalkRoute = pathname.startsWith("/talk") || pathname.startsWith("/us/talk");
  const rooms = space === "ourselves" ? OURSELVES_ROOMS : MYSELF_ROOMS;
  const activeRoomId = getActiveRoomId(pathname, space);
  const displayedRoomId = previewedRoomId ?? browsedRoomId;
  displayedRoomIdRef.current = displayedRoomId;
  const displayedRoom = rooms.find((r) => r.id === displayedRoomId) ?? rooms[0];
  const isPreviewingRoom = Boolean(
    previewedRoomId !== null && previewedRoomId !== browsedRoomId
  );
  const hoveredSpaceTarget: AppSpace | null =
    hoveredRailItem?.kind === "space" ? (hoveredRailItem.id as AppSpace) : null;
  const isHoveringUtility = hoveredRailItem?.kind === "utility";
  const isSettingsActive = pathname.startsWith("/vault");
  const sidebarCollapsed = onboarding.sidebarCollapsed;
  const sidebarShortcutLabel = isMac ? "⌘B" : "Ctrl+B";
  const mobilePageLabel = getMobilePageLabel(pathname, rooms, journeyTab);
  const settingsTooltipHint = serverOffline
    ? "Local server paused"
    : hasUnseenStorageWarning
      ? "Storage check suggested"
      : hasUnseenUpdate
        ? `${updateCount} update${updateCount === 1 ? "" : "s"} available`
        : "Preferences & privacy";

  /** Shared Dual-Rail inner body used by Desktop Docked, Desktop Hover Peek, and Mobile Drawer */
  const renderDualRail = (mode: "desktop" | "peek" | "mobile") => {
    const isMobile = mode === "mobile";
    const isPeek = mode === "peek";

    const hoverKey = !isMobile ? hoveredRailItem?.key ?? null : null;

    return (
      <div
        className="flex h-full w-full min-h-0"
        onPointerEnter={(e) => {
          if (e.pointerType !== "touch") handleDualRailEnter(isMobile);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") handleDualRailLeave(isMobile);
        }}
      >
        {/* RAIL 1: Airy 68px Space + 4-Room Icon Strip (consistent 40px targets, aligned baselines) */}
        <div
          className={`flex w-[68px] shrink-0 flex-col items-center justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/65 py-6 ${
            isPeek ? "rounded-l-3xl" : ""
          }`}
        >
          {/* Top: Space Icons + 4 Room Icons */}
          <div className="flex flex-col items-center">
            <div className="flex flex-col items-center gap-2">
              {/* Personal Space: LoveMyself */}
              <button
                type="button"
                onClick={() => {
                  clearRailHoverImmediately();
                  triggerSpaceSwitch("myself");
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === "touch") return;
                  handleRailItemEnter(
                    e.currentTarget,
                    {
                      key: `${mode}-space-myself`,
                      kind: "space",
                      id: "myself",
                      label: "LoveMyself",
                      hint: space === "myself" ? "Personal space" : "Switch to personal space",
                      dotTone: "myself",
                    },
                    isMobile
                  );
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType !== "touch") handleRailItemLeave(isMobile);
                }}
                onFocus={(e) => {
                  if (!isMobile && e.currentTarget.matches(":focus-visible")) {
                    handleRailItemEnter(
                      e.currentTarget,
                      {
                        key: `${mode}-space-myself`,
                        kind: "space",
                        id: "myself",
                        label: "LoveMyself",
                        hint: space === "myself" ? "Personal space" : "Switch to personal space",
                        dotTone: "myself",
                      },
                      isMobile
                    );
                  }
                }}
                onBlur={() => handleRailItemLeave(isMobile)}
                title={isMobile ? "LoveMyself (Personal space)" : undefined}
                aria-label="LoveMyself personal space"
                aria-current={space === "myself" ? "true" : undefined}
                className={`group relative flex h-10 w-10 items-center justify-center rounded-2xl transition-[color,background-color,transform,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.04] active:scale-[0.96] cursor-pointer ${
                  space === "myself"
                    ? "bg-white/[0.09] ring-1 ring-[var(--border-strong)]"
                    : "opacity-65 hover:opacity-100"
                }`}
              >
                {hoverKey === `${mode}-space-myself` && space !== "myself" && (
                  <motion.span
                    layoutId={`rail1-hover-halo-${mode}`}
                    transition={SPRING_PILL}
                    className="pointer-events-none absolute inset-0 rounded-2xl bg-white/[0.07] ring-1 ring-[#dfc9ae]/30"
                  />
                )}
                {space === "myself" && (
                  <span className="absolute -left-[14px] h-5 w-[3px] rounded-r-full bg-zinc-200 transition-all duration-200" />
                )}
                <span className="relative z-10 flex items-center justify-center">
                  <MyselfLogoMark compact />
                </span>
              </button>

              {/* Shared Space: LoveOurselves (when not hidden) */}
              {!ourselvesHidden && (
                <button
                  type="button"
                  onClick={() => {
                    clearRailHoverImmediately();
                    triggerSpaceSwitch("ourselves");
                  }}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "touch") return;
                    handleRailItemEnter(
                      e.currentTarget,
                      {
                        key: `${mode}-space-ourselves`,
                        kind: "space",
                        id: "ourselves",
                        label: "LoveOurselves",
                        hint:
                          space === "ourselves"
                            ? "Shared space"
                            : "Switch to couples space",
                        dotTone: "ourselves",
                      },
                      isMobile
                    );
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType !== "touch") handleRailItemLeave(isMobile);
                  }}
                  onFocus={(e) => {
                    if (!isMobile && e.currentTarget.matches(":focus-visible")) {
                      handleRailItemEnter(
                        e.currentTarget,
                        {
                          key: `${mode}-space-ourselves`,
                          kind: "space",
                          id: "ourselves",
                          label: "LoveOurselves",
                          hint:
                            space === "ourselves"
                              ? "Shared space"
                              : "Switch to couples space",
                          dotTone: "ourselves",
                        },
                        isMobile
                      );
                    }
                  }}
                  onBlur={() => handleRailItemLeave(isMobile)}
                  title={isMobile ? "LoveOurselves (Shared space)" : undefined}
                  aria-label="LoveOurselves shared space"
                  aria-current={space === "ourselves" ? "true" : undefined}
                  className={`group relative flex h-10 w-10 items-center justify-center rounded-2xl transition-[color,background-color,transform,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.04] active:scale-[0.96] cursor-pointer ${
                    space === "ourselves"
                      ? "bg-white/[0.09] ring-1 ring-[var(--border-strong)]"
                      : "opacity-65 hover:opacity-100"
                  }`}
                >
                  {hoverKey === `${mode}-space-ourselves` && space !== "ourselves" && (
                    <motion.span
                      layoutId={`rail1-hover-halo-${mode}`}
                      transition={SPRING_PILL}
                      className="pointer-events-none absolute inset-0 rounded-2xl bg-[#cfa397]/[0.1] ring-1 ring-[#cfa397]/30"
                    />
                  )}
                  {space === "ourselves" && (
                    <span className="absolute -left-[14px] h-5 w-[3px] rounded-r-full bg-emerald-300 transition-all duration-200" />
                  )}
                  <span className="relative z-10 flex items-center justify-center">
                    <OurselvesVennMark compact />
                  </span>
                </button>
              )}
            </div>

            <div className="my-3.5 h-px w-7 bg-[var(--border-subtle)]" />

            {/* 4 Calm Room Icons */}
            <nav aria-label={`${mode} room rail`} className="flex flex-col items-center gap-2">
              {rooms.map((room) => {
                const Icon = room.icon;
                const isDisplayed = displayedRoom.id === room.id;
                const isActiveRoute = activeRoomId === room.id;
                const roomKey = `${mode}-room-${space}-${room.id}`;
                const isHovered = hoverKey === roomKey;
                return (
                  <button
                    key={`${mode}-rail-${space}-${room.id}`}
                    type="button"
                    onClick={() => handleRoomIconClick(room, isMobile)}
                    onPointerEnter={(e) => {
                      if (e.pointerType === "touch") return;
                      handleRailItemEnter(
                        e.currentTarget,
                        {
                          key: roomKey,
                          kind: "room",
                          id: room.id,
                          label: room.label,
                        },
                        isMobile
                      );
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType !== "touch") handleRailItemLeave(isMobile);
                    }}
                    onFocus={(e) => {
                      if (!isMobile && e.currentTarget.matches(":focus-visible")) {
                        handleRailItemEnter(
                          e.currentTarget,
                          {
                            key: roomKey,
                            kind: "room",
                            id: room.id,
                            label: room.label,
                          },
                          isMobile
                        );
                      }
                    }}
                    onBlur={() => handleRailItemLeave(isMobile)}
                    title={isMobile ? room.label : undefined}
                    aria-label={room.label}
                    aria-pressed={isDisplayed}
                    className={`group relative flex h-10 w-10 items-center justify-center rounded-2xl transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.04] active:scale-[0.96] cursor-pointer ${
                      isDisplayed
                        ? "text-zinc-50"
                        : isActiveRoute
                          ? "bg-white/[0.04] text-zinc-200 hover:text-zinc-50"
                          : "text-zinc-500 hover:text-zinc-100"
                    }`}
                  >
                    {isHovered && !isDisplayed && (
                      <motion.span
                        layoutId={`rail1-hover-halo-${mode}`}
                        transition={SPRING_PILL}
                        className="pointer-events-none absolute inset-0 rounded-2xl bg-white/[0.06] ring-1 ring-white/[0.07]"
                      />
                    )}
                    {isDisplayed && (
                      <motion.span
                        layoutId={`dual-rail-room-${mode}-bg`}
                        transition={SPRING_PILL}
                        className={`pointer-events-none absolute inset-0 rounded-2xl transition-colors duration-200 ${
                          isPreviewingRoom
                            ? "bg-white/[0.08] ring-1 ring-white/[0.1]"
                            : "bg-white/[0.1]"
                        }`}
                      />
                    )}
                    {isActiveRoute && (
                      <motion.span
                        layoutId={`dual-rail-room-${mode}-bar`}
                        transition={SPRING_INDICATOR}
                        className={`absolute -left-[14px] rounded-r-full transition-colors duration-200 ${
                          isDisplayed && !isPreviewingRoom
                            ? "h-5 w-[3px] bg-emerald-300/90"
                            : "h-2.5 w-[3px] bg-zinc-400/75"
                        }`}
                      />
                    )}
                    <Icon className="relative z-10 h-[18px] w-[18px] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]" />
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom: Search, Theme, Settings (uniform 40px slots, baseline-locked to Rail 2 footer) */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                sfx.tick(520);
                clearRailHoverImmediately();
                if (isMobile) setMobileDrawerOpen(false);
                else closePeekImmediately();
                setTimeout(() => setPaletteOpen(true), isMobile ? 80 : 0);
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === "touch") return;
                handleRailItemEnter(
                  e.currentTarget,
                  {
                    key: `${mode}-util-search`,
                    kind: "utility",
                    id: "search",
                    label: "Quick Search",
                    hint: "Jump to any page or tool",
                    shortcut: isMac ? "⌘K" : "Ctrl+K",
                  },
                  isMobile
                );
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "touch") handleRailItemLeave(isMobile);
              }}
              onFocus={(e) => {
                if (!isMobile && e.currentTarget.matches(":focus-visible")) {
                  handleRailItemEnter(
                    e.currentTarget,
                    {
                      key: `${mode}-util-search`,
                      kind: "utility",
                      id: "search",
                      label: "Quick Search",
                      hint: "Jump to any page or tool",
                      shortcut: isMac ? "⌘K" : "Ctrl+K",
                    },
                    isMobile
                  );
                }
              }}
              onBlur={() => handleRailItemLeave(isMobile)}
              title={isMobile ? `Search (${isMac ? "⌘K" : "Ctrl+K"})` : undefined}
              aria-label="Search"
              className="group relative flex h-10 w-10 items-center justify-center rounded-2xl text-zinc-400 hover:text-zinc-100 transition-[color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.04] active:scale-[0.96] cursor-pointer"
            >
              {hoverKey === `${mode}-util-search` && (
                <motion.span
                  layoutId={`rail1-hover-halo-${mode}`}
                  transition={SPRING_PILL}
                  className="pointer-events-none absolute inset-0 rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.08]"
                />
              )}
              <Search className="relative z-10 h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-105" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              onPointerEnter={(e) => {
                if (e.pointerType === "touch") return;
                handleRailItemEnter(
                  e.currentTarget,
                  {
                    key: `${mode}-util-theme`,
                    kind: "utility",
                    id: "theme",
                    label: theme === "dark" ? "Warm Linen" : "Cozy Umber",
                    hint:
                      theme === "dark"
                        ? "Switch to light theme"
                        : "Switch to dark theme",
                  },
                  isMobile
                );
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "touch") handleRailItemLeave(isMobile);
              }}
              onFocus={(e) => {
                if (!isMobile && e.currentTarget.matches(":focus-visible")) {
                  handleRailItemEnter(
                    e.currentTarget,
                    {
                      key: `${mode}-util-theme`,
                      kind: "utility",
                      id: "theme",
                      label: theme === "dark" ? "Warm Linen" : "Cozy Umber",
                      hint:
                        theme === "dark"
                          ? "Switch to light theme"
                          : "Switch to dark theme",
                    },
                    isMobile
                  );
                }
              }}
              onBlur={() => handleRailItemLeave(isMobile)}
              title={
                isMobile
                  ? theme === "dark"
                    ? "Switch to Warm Linen (Light)"
                    : "Switch to Cozy Umber (Dark)"
                  : undefined
              }
              aria-label="Toggle theme"
              className="group relative flex h-10 w-10 items-center justify-center rounded-2xl text-zinc-400 hover:text-zinc-100 transition-[color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.04] active:scale-[0.96] cursor-pointer"
            >
              {hoverKey === `${mode}-util-theme` && (
                <motion.span
                  layoutId={`rail1-hover-halo-${mode}`}
                  transition={SPRING_PILL}
                  className="pointer-events-none absolute inset-0 rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.08]"
                />
              )}
              <AnimatePresence mode="wait" initial={false}>
                {theme === "dark" ? (
                  <motion.span
                    key="theme-icon-sun"
                    initial={{ opacity: 0, rotate: -45, scale: 0.72 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: 45, scale: 0.72 }}
                    transition={{ duration: 0.34, ease: EASE_PEACE }}
                    className="relative z-10 flex items-center justify-center"
                  >
                    <Sun className="h-[18px] w-[18px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-12" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="theme-icon-moon"
                    initial={{ opacity: 0, rotate: 45, scale: 0.72 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: -45, scale: 0.72 }}
                    transition={{ duration: 0.34, ease: EASE_PEACE }}
                    className="relative z-10 flex items-center justify-center"
                  >
                    <Moon className="h-[18px] w-[18px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-12" />
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

            <Link
              href="/vault"
              onClick={() => {
                sfx.tick(500);
                clearRailHoverImmediately();
                if (isMobile) setMobileDrawerOpen(false);
                else closePeekImmediately();
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === "touch") return;
                handleRailItemEnter(
                  e.currentTarget,
                  {
                    key: `${mode}-util-settings`,
                    kind: "utility",
                    id: "settings",
                    label: "Settings",
                    hint: settingsTooltipHint,
                    dotTone: settingsDotTone ?? undefined,
                  },
                  isMobile
                );
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "touch") handleRailItemLeave(isMobile);
              }}
              onFocus={(e) => {
                if (!isMobile && e.currentTarget.matches(":focus-visible")) {
                  handleRailItemEnter(
                    e.currentTarget,
                    {
                      key: `${mode}-util-settings`,
                      kind: "utility",
                      id: "settings",
                      label: "Settings",
                      hint: settingsTooltipHint,
                      dotTone: settingsDotTone ?? undefined,
                    },
                    isMobile
                  );
                }
              }}
              onBlur={() => handleRailItemLeave(isMobile)}
              title={isMobile ? settingsTitle : undefined}
              aria-label="Settings"
              className={`group relative flex h-10 w-10 items-center justify-center rounded-2xl transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.04] active:scale-[0.96] ${
                isSettingsActive
                  ? "bg-white/[0.1] text-zinc-50"
                  : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {hoverKey === `${mode}-util-settings` && !isSettingsActive && (
                <motion.span
                  layoutId={`rail1-hover-halo-${mode}`}
                  transition={SPRING_PILL}
                  className="pointer-events-none absolute inset-0 rounded-2xl bg-white/[0.07] ring-1 ring-white/[0.08]"
                />
              )}
              <SlidersHorizontal className="relative z-10 h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-105" />
              {settingsDotTone && (
                <span
                  className={`absolute z-10 top-2 right-2 h-1.5 w-1.5 rounded-full ${
                    settingsDotTone === "amber-pulse"
                      ? "bg-amber-400 animate-pulse"
                      : settingsDotTone === "amber"
                        ? "bg-amber-400"
                        : "bg-emerald-400"
                  }`}
                />
              )}
            </Link>
          </div>
        </div>

        {/* RAIL 2: Airy Contextual Room Panel (unified optical grid: 16px outer + 12px inner = 28px baseline) */}
        <div
          onPointerEnter={(e) => {
            if (e.pointerType !== "touch") handleRail2Enter(isMobile);
          }}
          className="relative flex flex-1 min-w-0 flex-col justify-between px-4 py-6 overflow-hidden"
        >
          {/* Subtle atmospheric reaction wash when hovering Rail 1 space or room icons */}
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-x-0 top-0 h-32 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              hoveredSpaceTarget === "ourselves" && space !== "ourselves"
                ? "opacity-100 bg-gradient-to-b from-[#cfa397]/[0.09] via-[#a8b19d]/[0.03] to-transparent"
                : hoveredSpaceTarget === "myself" && space !== "myself"
                  ? "opacity-100 bg-gradient-to-b from-[#dfc9ae]/[0.08] to-transparent"
                  : isPreviewingRoom
                    ? "opacity-100 bg-gradient-to-b from-white/[0.035] to-transparent"
                    : "opacity-0"
            }`}
          />

          <div className="relative z-10 space-y-6 overflow-y-auto -mx-1 px-1 flex-1 min-h-0">
            {/* Top Space Name + Collapse / Pin / Close (40px row locked to Rail 1 top dot) */}
            <div className="flex h-10 items-center justify-between gap-2">
              <div className="min-w-0 flex-1 overflow-hidden pl-0.5">
                <BrandSpaceSwitcher
                  space={space}
                  names={names}
                  compact
                  hideMark
                  onOpenChange={isPeek ? handlePeekSwitcherOpenChange : undefined}
                  onSelectComplete={() => {
                    if (isMobile) setMobileDrawerOpen(false);
                    else if (isPeek) closePeekImmediately();
                  }}
                />
              </div>

              {mode === "desktop" && (
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  aria-label={`Hide sidebar (${sidebarShortcutLabel})`}
                  title={`Hide sidebar (${sidebarShortcutLabel})`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-500/75 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              )}

              {mode === "peek" && (
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  aria-label={`Pin sidebar open (${sidebarShortcutLabel})`}
                  title={`Pin sidebar open (${sidebarShortcutLabel})`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] transition cursor-pointer"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              )}

              {mode === "mobile" && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    sfx.tick(440);
                  }}
                  aria-label="Close navigation"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Active / Previewed Room Title + Focused Items (directional glide + unified px-3 optical edge) */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${space}-${displayedRoom.id}`}
                initial={{ opacity: 0, y: roomDirection * 7 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: roomDirection * -5 }}
                transition={{ duration: 0.28, ease: EASE_SILK }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-2 px-3">
                  <div className="font-serif-soft text-lg text-zinc-100 leading-tight">
                    {displayedRoom.label}
                  </div>
                  <AnimatePresence>
                    {isPreviewingRoom && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0.94, x: 4 }}
                        animate={{ opacity: 1, scale: 1, x: 0 }}
                        exit={{ opacity: 0, scale: 0.94, x: 4 }}
                        transition={{ duration: 0.24, ease: EASE_SILK }}
                        className="rounded-full border border-[var(--border-subtle)] bg-white/[0.04] px-2 py-0.5 text-[10px] tracking-wide text-zinc-400"
                      >
                        Preview
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                <nav
                  aria-label={`${displayedRoom.label} pages`}
                  className="space-y-1.5"
                >
                  {displayedRoom.items.map((item) => {
                    const ItemIcon = item.icon;
                    const active = isRoomItemActive(pathname, journeyTab, item);
                    return (
                      <Link
                        key={`${mode}-${item.href}`}
                        href={item.href}
                        onMouseEnter={() => {
                          if (!item.href.includes("?")) router.prefetch(item.href);
                        }}
                        onFocus={() => {
                          if (!item.href.includes("?")) router.prefetch(item.href);
                        }}
                        onClick={(e) =>
                          handleRoomItemClick(e, item, displayedRoom.id, isMobile)
                        }
                        className={`relative group flex items-start gap-3 rounded-2xl px-3 py-3 transition-colors ${
                          active
                            ? "text-zinc-50"
                            : "text-zinc-300 hover:bg-white/[0.04] hover:text-zinc-100"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={`dual-rail-item-${mode}-${displayedRoom.id}`}
                            transition={SPRING_PILL}
                            className="absolute inset-0 rounded-2xl bg-white/[0.08]"
                          />
                        )}
                        <ItemIcon
                          className={`relative z-10 mt-[2px] h-4 w-4 shrink-0 transition-colors ${
                            active
                              ? "text-zinc-100"
                              : "text-zinc-500 group-hover:text-zinc-300"
                          }`}
                        />
                        <div className="relative z-10 min-w-0 flex-1 space-y-0.5">
                          <div className="text-xs sm:text-sm font-medium leading-snug truncate">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-zinc-500 leading-snug truncate">
                            {item.hint}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </nav>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Room Panel Bottom Footer: baseline-locked to Rail 1 bottom 40px Settings slot */}
          <div
            className={`relative z-10 space-y-2.5 border-t pt-4 shrink-0 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isHoveringUtility
                ? "border-[var(--border-strong)]"
                : "border-[var(--border-subtle)]"
            }`}
          >
            {serverOffline && (
              <button
                type="button"
                onClick={() => {
                  sfx.tick(520);
                  if (isMobile) setMobileDrawerOpen(false);
                  else closePeekImmediately();
                  setTroubleshootOpen(true);
                }}
                className="w-full flex items-center justify-between rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 hover:bg-amber-500/15 transition cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                  Offline
                </span>
                {offlineState.pendingCount > 0 && (
                  <span className="font-mono text-[10px]">
                    {offlineState.pendingCount}
                  </span>
                )}
              </button>
            )}

            {!webMode && !serverOffline && updateCount > 0 && (
              <Link
                href="/vault#updates"
                onClick={() => {
                  sfx.tick(560);
                  if (isMobile) setMobileDrawerOpen(false);
                  else closePeekImmediately();
                }}
                className="flex items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.14] px-3 py-2 text-xs text-emerald-200 transition"
              >
                <span className="flex items-center gap-2 font-medium">
                  <RotateCcw className="h-3.5 w-3.5 text-emerald-300" />
                  Update ready
                </span>
                <span className="font-mono text-[10px] text-emerald-300/90">
                  {updateCount}
                </span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => {
                sfx.tick(480);
                if (isMobile) setMobileDrawerOpen(false);
                else closePeekImmediately();
                setPauseOpen(true);
              }}
              title="60-second breathing reset & calm scripts (Cmd+Shift+G)"
              className="w-full flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.14] px-3 py-2.5 text-xs text-emerald-200 transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5 font-medium whitespace-nowrap">
                <Wind className="h-4 w-4 shrink-0 text-emerald-300" />
                Take a Breath
              </span>
              <span className="text-[11px] text-emerald-300/75 shrink-0">60s</span>
            </button>

            <div className="flex h-10 items-center justify-between gap-2 pl-1 pr-3">
              <div className="flex items-center gap-1">
                {mode !== "peek" && (
                  <>
                    <RemindersControl align="left" />
                    <AudioSanctuaryControl align="left" />
                  </>
                )}
                {lockConfig?.enabled && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.tick(440);
                      if (isMobile) setMobileDrawerOpen(false);
                      else closePeekImmediately();
                      lockSessionNow();
                    }}
                    title="Lock space now (Cmd+Shift+L)"
                    aria-label="Lock space now"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <span className="flex items-center gap-1.5 text-[11px] text-zinc-500 truncate">
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    serverOffline
                      ? "bg-amber-400"
                      : webMode || allLocalReady
                        ? "bg-emerald-400/90"
                        : "bg-zinc-500"
                  }`}
                />
                {webMode ? "On-device" : serverOffline ? "Paused" : "Local"}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <InitialLaunchSplash />
      <div
        className={`relative bg-[var(--bg-obsidian)] text-[var(--text-primary)] overflow-x-clip transition-colors duration-200 ${
          isTalkRoute ? "h-[100dvh] overflow-hidden" : "min-h-screen"
        }`}
      >
        {/* Subtle warm atmospheric wash */}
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

        <div
          className={`relative z-10 flex w-full ${
            isTalkRoute ? "h-[100dvh]" : "min-h-screen"
          }`}
        >
          {/* ==================== DESKTOP SPLIT DUAL-RAIL SIDEBAR (lg+) ==================== */}
          <div
            className={`hidden lg:block sticky top-0 h-screen shrink-0 z-40 overflow-hidden transition-[width] duration-[380ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
              sidebarCollapsed ? "lg:w-0" : "lg:w-[308px]"
            }`}
          >
            <aside
              aria-label="Primary dual-rail navigation"
              aria-hidden={sidebarCollapsed}
              className={`h-full w-[308px] border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-[transform,opacity,visibility,background-color,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                sidebarCollapsed
                  ? "-translate-x-3 opacity-0 invisible pointer-events-none"
                  : "translate-x-0 opacity-100 visible"
              }`}
            >
              {renderDualRail("desktop")}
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

          {/* Whisper-Subtle Floating Expand Button when Desktop Sidebar is Hidden */}
          <AnimatePresence>
            {sidebarCollapsed && !sidebarPeekOpen && (
              <motion.button
                type="button"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.3, ease: EASE_PEACE }}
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

          {/* Compact Floating Dual-Rail Hover Peek */}
          <AnimatePresence>
            {sidebarCollapsed && sidebarPeekOpen && (
              <motion.aside
                aria-label="Quick navigation sidebar"
                initial={{ opacity: 0, x: -16, scale: 0.985 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -14, scale: 0.985 }}
                transition={{ duration: 0.34, ease: EASE_PEACE }}
                onPointerEnter={keepPeekAlive}
                onPointerLeave={schedulePeekClose}
                className="hidden lg:flex fixed top-3.5 bottom-3.5 left-3 z-50 w-[304px] max-h-[calc(100vh-1.75rem)] rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-sidebar)]/95 backdrop-blur-2xl shadow-[0_22px_56px_-14px_rgba(0,0,0,0.48)] overflow-hidden"
              >
                {renderDualRail("peek")}
              </motion.aside>
            )}
          </AnimatePresence>

          {/* ==================== MAIN CONTENT COLUMN (Zero Top Sub-Tabs, Zero Bottom Bar) ==================== */}
          <div
            className={`relative z-10 flex-1 min-w-0 flex flex-col ${
              isTalkRoute ? "h-[100dvh] overflow-hidden" : "min-h-screen"
            }`}
          >
            {/* Mobile & Narrow Window Minimal Header (< lg) */}
            <header className="flex lg:hidden sticky top-0 z-40 shrink-0 h-14 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/92 backdrop-blur-xl px-3">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(true);
                    sfx.tick(540);
                  }}
                  aria-label="Open navigation"
                  aria-expanded={mobileDrawerOpen}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07] transition cursor-pointer"
                >
                  <PanelLeft className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-2 min-w-0">
                  {space === "ourselves" ? (
                    <OurselvesVennMark compact />
                  ) : (
                    <MyselfLogoMark compact />
                  )}
                  <span className="text-sm font-medium text-zinc-100 truncate">
                    {mobilePageLabel}
                  </span>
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
                  aria-label="Open Take a Breath"
                  title="Take a Breath (60s reset)"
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
                  title={settingsTitle}
                  aria-label="Settings"
                  className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
                    isSettingsActive
                      ? "bg-white/[0.09] text-zinc-100"
                      : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  {settingsDotTone && (
                    <span
                      className={`absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ${
                        settingsDotTone === "amber-pulse"
                          ? "bg-amber-400 animate-pulse"
                          : settingsDotTone === "amber"
                            ? "bg-amber-400"
                            : "bg-emerald-400"
                      }`}
                    />
                  )}
                </Link>
              </div>
            </header>

            <OfflineBanner
              troubleshootOpen={troubleshootOpen}
              onCloseTroubleshoot={() => setTroubleshootOpen(false)}
              onOpenTroubleshoot={() => setTroubleshootOpen(true)}
            />

            <main
              className={`relative z-10 flex-1 min-w-0 ${
                isTalkRoute
                  ? "min-h-0 flex flex-col overflow-hidden"
                  : "pb-12 md:pb-16"
              }`}
            >
              <RouteContentFrame
                pathname={pathname}
                isTalkRoute={isTalkRoute}
                sidebarCollapsed={sidebarCollapsed}
              >
                {children}
              </RouteContentFrame>
            </main>
          </div>
        </div>

        {/* ==================== MOBILE DUAL-RAIL SLIDE-OVER DRAWER (< lg) ==================== */}
        {mounted &&
          createPortal(
            <AnimatePresence>
              {mobileDrawerOpen && (
                <div className="fixed inset-0 z-[95] lg:hidden">
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={TRANSITION_BACKDROP}
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      sfx.tick(440);
                    }}
                    className="fixed inset-0 bg-black/55 backdrop-blur-sm"
                  />

                  <motion.aside
                    aria-label="Mobile dual-rail navigation"
                    initial={{ x: "-100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "-100%" }}
                    transition={{ duration: 0.38, ease: EASE_PEACE }}
                    className="fixed inset-y-0 left-0 flex w-[88vw] max-w-[344px] border-r border-[var(--border-strong)] bg-[var(--bg-sidebar)] shadow-2xl"
                  >
                    {renderDualRail("mobile")}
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
          createPortal(
            <AnimatePresence>
              {hoveredRailItem && (
                <motion.div
                  key="rail1-gliding-tooltip"
                  initial={{
                    opacity: 0,
                    x: -6,
                    y: hoveredRailItem.centerY,
                    scale: 0.96,
                  }}
                  animate={{
                    opacity: 1,
                    x: 0,
                    y: hoveredRailItem.centerY,
                    scale: 1,
                  }}
                  exit={{
                    opacity: 0,
                    x: -5,
                    scale: 0.97,
                    transition: { duration: 0.18, ease: EASE_SILK },
                  }}
                  transition={{
                    y: SPRING_INDICATOR,
                    opacity: TRANSITION_TOOLTIP,
                    x: { duration: 0.24, ease: EASE_SILK },
                    scale: TRANSITION_TOOLTIP,
                  }}
                  style={{
                    position: "fixed",
                    top: 0,
                    left: hoveredRailItem.left,
                    transformOrigin: "left center",
                  }}
                  className="pointer-events-none z-[96] hidden lg:block"
                >
                  <div
                    role="tooltip"
                    className={`relative -translate-y-1/2 rounded-xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)]/95 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.48)] backdrop-blur-xl ${
                      hoveredRailItem.hint ? "px-3 py-2" : "px-2.5 py-1.5"
                    }`}
                  >
                    {/* Soft left directional caret */}
                    <span
                      aria-hidden
                      className="absolute -left-[5px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 rounded-[2px] border-b border-l border-[var(--tooltip-border)] bg-[var(--tooltip-bg)]"
                    />
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={hoveredRailItem.key}
                        initial={{ opacity: 0, y: 2 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -2 }}
                        transition={{ duration: 0.18, ease: EASE_SILK }}
                        className="relative z-10 flex items-center gap-2.5 whitespace-nowrap"
                      >
                        {hoveredRailItem.dotTone && (
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              hoveredRailItem.dotTone === "myself"
                                ? "bg-[#e7d6c0]"
                                : hoveredRailItem.dotTone === "ourselves"
                                  ? "bg-[#cfa397]"
                                  : hoveredRailItem.dotTone === "amber-pulse"
                                    ? "bg-amber-400 animate-pulse"
                                    : hoveredRailItem.dotTone === "amber"
                                      ? "bg-amber-400"
                                      : "bg-emerald-400"
                            }`}
                          />
                        )}
                        <div className={hoveredRailItem.hint ? "space-y-0.5" : ""}>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-zinc-100 leading-none">
                              {hoveredRailItem.label}
                            </span>
                            {hoveredRailItem.shortcut && (
                              <kbd className="rounded-md border border-[var(--border-subtle)] bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] leading-none text-zinc-300">
                                {hoveredRailItem.shortcut}
                              </kbd>
                            )}
                          </div>
                          {hoveredRailItem.hint && (
                            <div className="text-[11px] text-zinc-400 leading-tight">
                              {hoveredRailItem.hint}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}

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
