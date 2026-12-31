"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { atmosphericWash } from "@/lib/glow";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  BarChart3,
  Bookmark,
  BookMarked,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  Dumbbell,
  Feather,
  Flower2,
  Footprints,
  HeartHandshake,
  Home,
  Layers,
  LayoutGrid,
  Library,
  Lock,
  MessageCircleHeart,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Repeat,
  RotateCcw,
  Route,
  ScanSearch,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Stethoscope,
  Users,
  Wind,
  X,
} from "lucide-react";
import {
  BrandSpaceSwitcher,
  MyselfLogoMark,
  OurselvesVennMark,
} from "@/components/BrandSpaceSwitcher";
import { InitialLaunchSplash } from "@/components/InitialLaunchSplash";
import { PageErrorBoundary } from "@/components/PageErrorBoundary";
import { ThemePickerPopover } from "@/components/ThemePickerPopover";
import type { SpaceTransitionState } from "@/components/SpaceTransitionOverlay";
import {
  DEFAULT_THEME_ID,
  applyThemeId,
  getOppositePolarityTheme,
  getThemeMeta,
  readDomThemeId,
  subscribeThemeChange,
  type ThemeId,
} from "@/lib/theme";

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
const CalmToastHost = dynamic(
  () => import("@/components/CalmToastHost").then((m) => m.CalmToastHost),
  { ssr: false }
);
const PwaDrawerBanner = dynamic(
  () => import("@/components/PwaInstallCard").then((m) => m.PwaDrawerBanner),
  { ssr: false }
);
const OfflineBanner = dynamic(
  () => import("@/components/OfflineBanner").then((m) => m.OfflineBanner),
  { ssr: false }
);
const AudioSanctuaryControl = dynamic(
  () =>
    import("@/components/AudioSanctuaryPopover").then(
      (m) => m.AudioSanctuaryControl
    ),
  {
    ssr: false,
    loading: () => <span className="inline-block h-7 w-7 shrink-0" aria-hidden />,
  }
);
const RemindersControl = dynamic(
  () =>
    import("@/components/RemindersPopover").then((m) => m.RemindersControl),
  {
    ssr: false,
    loading: () => <span className="inline-block h-7 w-7 shrink-0" aria-hidden />,
  }
);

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
import type { CloudSyncState } from "@/lib/cloudSync";
import { initPwaLifecycle } from "@/lib/pwaInstall";
import { CLOUD_SYNCED_EVENT } from "@/lib/syncEvents";
import { showCalmToast } from "@/lib/toastStore";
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
  DEFAULT_WORKSPACE_PREFS,
  getWorkspacePrefs,
  subscribeWorkspacePrefs,
  updateWorkspacePrefs,
  type WorkspacePrefs,
} from "@/lib/workspacePrefs";
import {
  EASE_PEACE,
  SPRING_PILL,
  TRANSITION_BACKDROP,
  TRANSITION_PAGE,
} from "@/lib/motion";
import { sfx } from "@/lib/sfx";

const IS_WEB_RUNTIME = process.env.NEXT_PUBLIC_MIRROR_RUNTIME === "web";

function hasQuickWebActivity(): boolean {
  if (typeof window === "undefined") return false;
  try {
    for (const key of [
      "lovemyself_checkins_v1",
      "lovemyself_assessments_v1",
      "lovemyself_wins_v1",
    ]) {
      const raw = window.localStorage.getItem(key);
      if (raw && raw.length > 4 && raw !== "[]") return true;
    }
  } catch {
    // ignore
  }
  return false;
}

const DEFAULT_CLOUD_SYNC_STATE: CloudSyncState = {
  enabled: false,
  syncKey: null,
  status: "off",
  lastVersion: 0,
  lastSyncedAt: null,
  lastError: null,
};

type RoomId = "home" | "practice" | "keep" | "journey" | "connections";
type JourneyTabId = "trends" | "canvas" | "markers" | "reviews" | "yearbook";
type ConnectionsTabId = "care" | "circle";

interface RoomPageItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  journeyTab?: JourneyTabId;
  connectionsTab?: ConnectionsTabId;
}

interface NavRoom {
  id: RoomId;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  items: RoomPageItem[];
}

const MYSELF_ROOMS: NavRoom[] = [
  {
    id: "home",
    label: "Home",
    href: "/",
    icon: Home,
    items: [
      { href: "/", label: "Summary", icon: LayoutGrid },
      { href: "/check-in", label: "Quick Check-in", icon: PlusCircle },
      { href: "/assessment", label: "Deep Reflection", icon: ClipboardCheck },
    ],
  },
  {
    id: "practice",
    label: "Practice",
    href: "/practice",
    icon: Sprout,
    items: [
      { href: "/practice", label: "Scenarios", icon: Dumbbell },
      { href: "/flashcards", label: "Practice Deck", icon: Layers },
      { href: "/talk", label: "Talk", icon: MessageCircleHeart },
    ],
  },
  {
    id: "keep",
    label: "Notes",
    href: "/wins",
    icon: Bookmark,
    items: [
      { href: "/wins", label: "Small Wins", icon: Flower2 },
      { href: "/patterns", label: "Patterns", icon: Feather },
      { href: "/epiphanies", label: "Epiphanies", icon: BookOpen },
      { href: "/library", label: "Library", icon: Library },
    ],
  },
  {
    id: "journey",
    label: "Journey",
    href: "/insights",
    icon: Footprints,
    items: [
      {
        href: "/insights",
        label: "Review",
        icon: ScanSearch,
        journeyTab: "reviews",
      },
      {
        href: "/insights?tab=trends",
        label: "Trends",
        icon: BarChart3,
        journeyTab: "trends",
      },
      {
        href: "/insights?tab=yearbook",
        label: "Yearbook",
        icon: BookMarked,
        journeyTab: "yearbook",
      },
    ],
  },
  {
    id: "connections",
    label: "Connections",
    href: "/connections",
    icon: HeartHandshake,
    items: [
      {
        href: "/connections",
        label: "Care & Therapy",
        icon: Stethoscope,
        connectionsTab: "care",
      },
      {
        href: "/connections?tab=circle",
        label: "Support Circle",
        icon: Users,
        connectionsTab: "circle",
      },
    ],
  },
];

const OURSELVES_ROOMS: NavRoom[] = [
  {
    id: "home",
    label: "Home",
    href: "/us",
    icon: Home,
    items: [
      { href: "/us", label: "Our Summary", icon: LayoutGrid },
      { href: "/us/today", label: "Quick Check-in", icon: PlusCircle },
      { href: "/us/check-in", label: "Deep Reflection", icon: ClipboardCheck },
    ],
  },
  {
    id: "practice",
    label: "Practice",
    href: "/us/talk",
    icon: Sprout,
    items: [
      { href: "/us/talk", label: "Couples Talk", icon: MessageCircleHeart },
      { href: "/us/practice", label: "Scenarios", icon: HeartHandshake },
    ],
  },
  {
    id: "keep",
    label: "Remember",
    href: "/us/loops",
    icon: Bookmark,
    items: [
      { href: "/us/loops", label: "Our Loops", icon: Repeat },
      { href: "/us/appreciations", label: "Appreciations", icon: Sparkles },
    ],
  },
  {
    id: "journey",
    label: "Journey",
    href: "/us/journey",
    icon: Footprints,
    items: [{ href: "/us/journey", label: "Our Journey", icon: Route }],
  },
];

function getActiveRoomId(
  pathname: string,
  space: AppSpace,
  connectionsTab: ConnectionsTabId = "care"
): RoomId | null {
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
  if (
    pathname.startsWith("/talk") ||
    pathname.startsWith("/practice") ||
    pathname.startsWith("/flashcards")
  ) {
    return "practice";
  }
  if (
    pathname.startsWith("/patterns") ||
    pathname.startsWith("/soft-spots") ||
    pathname.startsWith("/wins") ||
    pathname.startsWith("/epiphanies") ||
    pathname.startsWith("/library")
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
  if (pathname.startsWith("/connections")) {
    return "connections";
  }
  return null;
}

function isRoomItemActive(
  pathname: string,
  journeyTab: JourneyTabId,
  connectionsTab: ConnectionsTabId,
  item: RoomPageItem
): boolean {
  if (item.journeyTab) {
    if (pathname.startsWith("/insights")) return journeyTab === item.journeyTab;
    if (item.journeyTab === "trends" && pathname.startsWith("/analytics")) return true;
    if (item.journeyTab === "markers" && pathname.startsWith("/markers")) return true;
    if (item.journeyTab === "reviews" && pathname.startsWith("/reviews")) return true;
    return false;
  }
  if (item.connectionsTab) {
    return pathname.startsWith("/connections") && connectionsTab === item.connectionsTab;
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
  journeyTab: JourneyTabId,
  connectionsTab: ConnectionsTabId
): string {
  if (pathname.startsWith("/vault")) return "Settings";
  if (pathname.startsWith("/privacy")) return "Privacy";
  if (pathname.startsWith("/terms")) return "Terms & Safety";
  if (pathname.startsWith("/appendix")) return "Appendix";
  if (pathname.startsWith("/emotional-age")) return "Emotional Age";
  if (pathname.startsWith("/lenses")) return "14 Lenses";
  if (pathname.startsWith("/markers")) return "20 Markers";
  if (pathname.startsWith("/insights") && journeyTab === "canvas") return "Mind Canvas";
  if (pathname.startsWith("/insights") && journeyTab === "markers") return "20 Markers";
  if (pathname.startsWith("/insights") && journeyTab === "yearbook") return "Yearbook";
  if (pathname.startsWith("/check-in") || pathname.startsWith("/live")) return "Check-in";
  for (const room of rooms) {
    for (const item of room.items) {
      if (isRoomItemActive(pathname, journeyTab, connectionsTab, item)) return item.label;
    }
  }
  return rooms[0]?.label || "Home";
}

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
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={TRANSITION_PAGE}
          className={
            pathname.startsWith("/us/talk")
              ? "flex-1 min-h-0 flex flex-col mx-auto w-full max-w-4xl px-4 sm:px-6 md:px-10"
              : "flex-1 min-h-0 flex flex-col w-full"
          }
        >
          {children}
        </motion.div>
      ) : (
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={TRANSITION_PAGE}
          className={`mx-auto w-full max-w-[980px] px-4 py-5 sm:px-6 sm:py-8 md:px-10 lg:px-12 lg:py-10 transition-[padding] duration-300 ${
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
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const themeMeta = getThemeMeta(themeId);
  const theme = themeMeta.polarity;
  const themeMood = themeMeta.mood;
  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [offlineState, setOfflineState] = useState<OfflineSyncState>(getOfflineState);
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>(
    DEFAULT_CLOUD_SYNC_STATE
  );
  const [troubleshootOpen, setTroubleshootOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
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
    sidebarCollapsed: false,
  });
  const [workspacePrefs, setWorkspacePrefs] = useState<WorkspacePrefs>(
    DEFAULT_WORKSPACE_PREFS
  );
  const [expandedRoomId, setExpandedRoomId] = useState<RoomId | null>("home");
  const [journeyTab, setJourneyTab] = useState<JourneyTabId>("reviews");
  const [connectionsTab, setConnectionsTab] = useState<ConnectionsTabId>("care");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileRoomSheetId, setMobileRoomSheetId] = useState<RoomId | null>(null);
  const [sidebarPeekOpen, setSidebarPeekOpen] = useState(false);
  const peekOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekSwitcherOpenRef = useRef(false);
  const peekHoveredRef = useRef(false);
  const [mounted, setMounted] = useState(false);

  const webMode = IS_WEB_RUNTIME;

  useEffect(() => {
    const stopPwaLifecycle = initPwaLifecycle();
    // Support Home Screen long-press shortcut /?breath=1
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("breath") === "1") {
        setPauseOpen(true);
        sp.delete("breath");
        const nextQuery = sp.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`;
        try {
          window.history.replaceState(null, "", nextUrl);
        } catch {
          // ignore
        }
      }
    }

    // Lazily load the full E2EE cloud sync engine only when Private Sync is actually turned on
    let unsubCloud: (() => void) | null = null;
    let stopCloudLifecycle: (() => void) | null = null;
    let cloudBooted = false;
    let disposed = false;

    const ensureCloudSyncBooted = () => {
      if (cloudBooted || disposed || typeof window === "undefined") return;
      let hasConfig = false;
      try {
        hasConfig = Boolean(window.localStorage.getItem("lovemyself_cloud_sync_v1"));
      } catch {
        hasConfig = false;
      }
      if (!hasConfig) {
        setCloudSyncState(DEFAULT_CLOUD_SYNC_STATE);
        return;
      }
      cloudBooted = true;
      void import("@/lib/cloudSync")
        .then((mod) => {
          if (disposed) return;
          unsubCloud = mod.subscribeCloudSyncState((next) => {
            setCloudSyncState((prev) =>
              prev.enabled === next.enabled &&
              prev.status === next.status &&
              prev.lastSyncedAt === next.lastSyncedAt
                ? prev
                : next
            );
          });
          stopCloudLifecycle = mod.startCloudSyncLifecycle();
        })
        .catch(() => {
          cloudBooted = false;
        });
    };

    ensureCloudSyncBooted();

    const onCloudConfigChanged = () => {
      ensureCloudSyncBooted();
    };
    const onCloudSynced = (ev: Event) => {
      const detail = (ev as CustomEvent<{ addedTotal?: number }>).detail;
      const count = Number(detail?.addedTotal || 0);
      if (count > 0) {
        showCalmToast({
          message: `Synced ${count} new update${count === 1 ? "" : "s"} from your other device`,
          tone: "sage",
        });
      }
    };
    const onOpenBreath = () => {
      setPauseOpen(true);
    };
    window.addEventListener("lovemyself:cloud-sync-config-changed", onCloudConfigChanged);
    window.addEventListener(CLOUD_SYNCED_EVENT, onCloudSynced);
    window.addEventListener("lovemyself:open-breath", onOpenBreath);
    return () => {
      disposed = true;
      unsubCloud?.();
      stopCloudLifecycle?.();
      stopPwaLifecycle();
      window.removeEventListener("lovemyself:cloud-sync-config-changed", onCloudConfigChanged);
      window.removeEventListener(CLOUD_SYNCED_EVENT, onCloudSynced);
      window.removeEventListener("lovemyself:open-breath", onOpenBreath);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const syncDesktop = () => setIsDesktop(mq.matches);
    syncDesktop();
    mq.addEventListener("change", syncDesktop);
    return () => mq.removeEventListener("change", syncDesktop);
  }, []);

  useEffect(() => {
    installOfflineResilience();
    const unsubOffline = subscribeOfflineState(setOfflineState);
    const unsubSpace = subscribeActiveSpace(setSpace);
    const unsubNames = subscribePersonalNames(setNames);
    const unsubOnboarding = subscribeOnboarding(setOnboarding);
    setWorkspacePrefs(getWorkspacePrefs());
    const unsubWorkspace = subscribeWorkspacePrefs(setWorkspacePrefs);
    const syncLock = () => {
      const cfg = getPrivacyLockConfig();
      setLockConfig(cfg);
      const shouldLock = Boolean(cfg?.enabled && !isSessionUnlocked());
      setIsLocked(shouldLock);
      if (shouldLock) {
        void import("@/lib/audioController").then((m) =>
          m.audioSanctuary.stopSpeaking()
        );
      }
    };
    syncLock();
    const unsubLock = subscribePrivacyLock(syncLock);
    const onStorageWarn = () => {
      setHasUnseenStorageWarning(true);
    };
    window.addEventListener("lovemyself:storage-warning", onStorageWarn);
    const unsubStorageWarn = () => {
      window.removeEventListener("lovemyself:storage-warning", onStorageWarn);
    };
    try {
      const savedSeen = window.localStorage.getItem("lovemyself_seen_update_key_v1") || "";
      setSeenUpdateKey(savedSeen);
    } catch {
      // ignore
    }

    // Honor saved Sound Sanctuary prefs immediately (even on mobile / collapsed sidebar)
    // without eagerly bundling audioController into /layout when ambient music is off
    let cleanupAmbientGesture: (() => void) | null = null;
    try {
      const audioRaw = window.localStorage.getItem("mirror_audio_sanctuary_v2");
      if (audioRaw) {
        const audioParsed = JSON.parse(audioRaw) as {
          ambientOn?: boolean;
          sfxOn?: boolean;
        };
        if (audioParsed?.sfxOn === false) {
          sfx.enabled = false;
        }
        if (audioParsed?.ambientOn) {
          let controllerPromise: Promise<typeof import("@/lib/audioController")> | null =
            import("@/lib/audioController");
          const wakeAmbient = () => {
            if (!controllerPromise) {
              controllerPromise = import("@/lib/audioController");
            }
            void controllerPromise.then((m) => m.audioSanctuary.ensureAmbientRunning());
          };
          window.addEventListener("pointerdown", wakeAmbient, {
            passive: true,
            capture: true,
            once: true,
          });
          window.addEventListener("keydown", wakeAmbient, {
            passive: true,
            capture: true,
            once: true,
          });
          window.addEventListener("touchstart", wakeAmbient, {
            passive: true,
            capture: true,
            once: true,
          });
          cleanupAmbientGesture = () => {
            window.removeEventListener("pointerdown", wakeAmbient, true);
            window.removeEventListener("keydown", wakeAmbient, true);
            window.removeEventListener("touchstart", wakeAmbient, true);
          };
        }
      }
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

    const currentThemeId = readDomThemeId();
    setThemeId(currentThemeId);
    const unsubTheme = subscribeThemeChange((meta) => {
      setThemeId(meta.id);
    });

    let welcomeTimer: ReturnType<typeof setTimeout> | null = null;
    const needsOnboardingCheck = !initialOnboarding.introSeen && !pathname.startsWith("/pair");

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
        next === "reviews" ||
        next === "yearbook"
      ) {
        setJourneyTab(next);
      }
    };
    window.addEventListener("lovemyself:journey-tab-changed", onJourneyTabChanged);

    const onConnectionsTabChanged = (ev: Event) => {
      const next = (ev as CustomEvent<{ tab?: ConnectionsTabId }>).detail?.tab;
      if (next === "care" || next === "circle") {
        setConnectionsTab(next);
        setExpandedRoomId("connections");
      }
    };
    window.addEventListener("lovemyself:connections-tab-changed", onConnectionsTabChanged);

    if (webMode) {
      let idleHandle: number | null = null;
      const warmCouplesSpaces = () => {
        void import("@/lib/couplesStore").then((m) => m.loadCouplesSpacesState());
      };
      if (pathname.startsWith("/us")) {
        warmCouplesSpaces();
      } else if (typeof window.requestIdleCallback === "function") {
        idleHandle = window.requestIdleCallback(warmCouplesSpaces, { timeout: 2500 });
      } else {
        idleHandle = window.setTimeout(warmCouplesSpaces, 1200);
      }
      if (needsOnboardingCheck) {
        applyActivityCheck(hasQuickWebActivity());
      }
      return () => {
        if (idleHandle !== null) {
          if (typeof window.cancelIdleCallback === "function") {
            window.cancelIdleCallback(idleHandle);
          } else {
            window.clearTimeout(idleHandle);
          }
        }
        if (welcomeTimer) clearTimeout(welcomeTimer);
        cleanupAmbientGesture?.();
        unsubOffline();
        unsubSpace();
        unsubTheme();
        unsubNames();
        unsubOnboarding();
        unsubWorkspace();
        unsubLock();
        unsubStorageWarn();
        document.removeEventListener("visibilitychange", onVisChange);
        window.removeEventListener("lovemyself:open-welcome", onOpenWelcome);
        window.removeEventListener("lovemyself:journey-tab-changed", onJourneyTabChanged);
        window.removeEventListener("lovemyself:connections-tab-changed", onConnectionsTabChanged);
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
      cleanupAmbientGesture?.();
      unsubOffline();
      unsubSpace();
      unsubTheme();
      unsubNames();
      unsubOnboarding();
      unsubWorkspace();
      unsubLock();
      unsubStorageWarn();
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("lovemyself:open-welcome", onOpenWelcome);
      window.removeEventListener("lovemyself:journey-tab-changed", onJourneyTabChanged);
      window.removeEventListener("lovemyself:connections-tab-changed", onConnectionsTabChanged);
      window.removeEventListener("lovemyself:synced", onSynced);
      window.removeEventListener("lovemyself:update-info", onUpdateInfo);
      if (updateCheckTimer) clearTimeout(updateCheckTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webMode]);

  // Sync space, expanded accordion room, and journey tab on route change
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

    let nextConnectionsTab: ConnectionsTabId = connectionsTab;
    if (typeof window !== "undefined" && pathname.startsWith("/connections")) {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get("tab");
      if (t === "circle") {
        nextConnectionsTab = t;
      } else {
        nextConnectionsTab = "care";
      }
      setConnectionsTab(nextConnectionsTab);
    }

    const matchedRoom = getActiveRoomId(pathname, nextSpace, nextConnectionsTab);
    if (matchedRoom) setExpandedRoomId(matchedRoom);

    if (typeof window !== "undefined" && pathname.startsWith("/insights")) {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get("tab");
      if (
        t === "canvas" ||
        t === "markers" ||
        t === "reviews" ||
        t === "trends" ||
        t === "yearbook"
      ) {
        setJourneyTab(t);
      } else {
        setJourneyTab("reviews");
      }
    }

    setMobileDrawerOpen(false);
    setMobileRoomSheetId(null);
    if (peekOpenTimerRef.current) clearTimeout(peekOpenTimerRef.current);
    if (peekCloseTimerRef.current) clearTimeout(peekCloseTimerRef.current);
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

  // Lock background scroll & close mobile drawer on Escape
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
        const spaceId = detail.couplesSpaceId;
        void import("@/lib/couplesStore").then((m) => m.selectCouplesSpace(spaceId));
      }

      transitionTimersRef.current.forEach((t) => clearTimeout(t));
      transitionTimersRef.current = [];

      sfx.spaceShift(targetSpace);
      setSpaceTransition({ id: Date.now(), to: targetSpace });

      const swapTimer = setTimeout(() => {
        setActiveSpace(targetSpace);
        setSpace(targetSpace);
        setExpandedRoomId("home");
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

  // Global shortcuts: Cmd/Ctrl + B (Toggle sidebar), Cmd/Ctrl + K (Search), Cmd/Ctrl + Shift + G (Pause), Cmd/Ctrl + Shift + L (Lock)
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

  const closePeekImmediately = () => {
    clearPeekTimers();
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
    sfx.tick(next ? 440 : 560);
    clearPeekTimers();
    peekHoveredRef.current = false;
    setSidebarPeekOpen(false);
    updateOnboardingState({ sidebarCollapsed: next });
  };

  const selectTheme = (nextId: ThemeId) => {
    const nextMeta = getThemeMeta(nextId);
    sfx.tick(nextMeta.polarity === "light" ? 640 : 460);
    applyThemeId(nextId, {
      animate: true,
      onCommit: (meta) => {
        setThemeId(meta.id);
      },
    });
  };

  const toggleTheme = () => {
    selectTheme(getOppositePolarityTheme(themeId));
  };

  const handleRoomHeaderClick = (room: NavRoom, isMobileDrawer = false) => {
    if (room.items.length === 1) {
      sfx.tick(540);
      setExpandedRoomId(room.id);
      router.push(room.href);
      if (isMobileDrawer) setMobileDrawerOpen(false);
      else closePeekImmediately();
      return;
    }
    const willOpen = expandedRoomId !== room.id;
    sfx.tick(willOpen ? 510 : 450);
    setExpandedRoomId(willOpen ? room.id : null);
  };

  const handleRoomItemClick = (
    e: React.MouseEvent,
    item: RoomPageItem,
    roomId: RoomId,
    isMobileDrawer = false
  ) => {
    const active = isRoomItemActive(pathname, journeyTab, connectionsTab, item);
    sfx.tick(active ? 440 : 540);
    setExpandedRoomId(roomId);
    if (item.journeyTab && pathname.startsWith("/insights")) {
      e.preventDefault();
      setJourneyTab(item.journeyTab);
      window.dispatchEvent(
        new CustomEvent("lovemyself:journey-tab", {
          detail: { tab: item.journeyTab },
        })
      );
    } else if (item.connectionsTab && pathname.startsWith("/connections")) {
      e.preventDefault();
      setConnectionsTab(item.connectionsTab);
      window.dispatchEvent(
        new CustomEvent("lovemyself:connections-tab", {
          detail: { tab: item.connectionsTab },
        })
      );
    }
    if (isMobileDrawer) setMobileDrawerOpen(false);
    else closePeekImmediately();
  };

  const handleRoomItemPrefetch = (item: RoomPageItem) => {
    if (item.journeyTab) {
      if (pathname.startsWith("/insights")) {
        window.dispatchEvent(
          new CustomEvent("lovemyself:journey-prefetch", {
            detail: { tab: item.journeyTab },
          })
        );
      } else {
        router.prefetch("/insights");
      }
      return;
    }
    if (item.connectionsTab) {
      if (!pathname.startsWith("/connections")) {
        router.prefetch("/connections");
      }
      return;
    }
    if (!item.href.includes("?")) router.prefetch(item.href);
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

  // Left-edge swipe-right gesture on mobile (< lg) to open the navigation drawer
  useEffect(() => {
    if (typeof window === "undefined") return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 1024) return;
      if (mobileDrawerOpen || mobileRoomSheetId || pauseOpen || paletteOpen || welcomeOpen || isLocked) {
        return;
      }
      // Never intercept Mind Canvas gestures
      if (pathname.startsWith("/insights") && journeyTab === "canvas") return;
      const touch = e.touches[0];
      if (!touch) return;
      // Trigger only from the left 28px edge so normal page interactions & horizontal carousels stay untouched
      if (touch.clientX <= 28) {
        startX = touch.clientX;
        startY = touch.clientY;
        tracking = true;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking) return;
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = Math.abs(touch.clientY - startY);
      if (dy > 44 && dy > dx) {
        tracking = false;
        return;
      }
      if (dx >= 48 && dy < dx * 0.75) {
        tracking = false;
        setMobileDrawerOpen(true);
        sfx.tick(540);
      }
    };

    const onTouchEnd = () => {
      tracking = false;
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [mobileDrawerOpen, mobileRoomSheetId, pauseOpen, paletteOpen, welcomeOpen, isLocked, pathname, journeyTab]);

  const isFullHeightTalkShell =
    !webMode && (pathname.startsWith("/talk") || pathname.startsWith("/us/talk"));
  const talkAiUnavailable =
    webMode || serverOffline || Boolean(health && !health.ollama.reachable);
  const rooms = useMemo(() => {
    if (space === "ourselves") return OURSELVES_ROOMS;
    // Progressive disclosure: Simple mode defaults to 3 calm rooms (Home, Practice, Notes)
    if (workspacePrefs.depth === "simple") {
      return MYSELF_ROOMS.filter(
        (r) => r.id === "home" || r.id === "practice" || r.id === "keep"
      );
    }
    return MYSELF_ROOMS;
  }, [space, workspacePrefs.depth]);
  const allSpaceRooms = space === "ourselves" ? OURSELVES_ROOMS : MYSELF_ROOMS;
  const activeRoomId = getActiveRoomId(pathname, space, connectionsTab);
  const activeRoom = allSpaceRooms.find((r) => r.id === activeRoomId) || null;
  const navigateMobileRoomItem = (item: RoomPageItem, roomId: RoomId) => {
    const active = isRoomItemActive(pathname, journeyTab, connectionsTab, item);
    sfx.tick(active ? 440 : 540);
    setExpandedRoomId(roomId);
    if (item.journeyTab && pathname.startsWith("/insights")) {
      setJourneyTab(item.journeyTab);
      window.dispatchEvent(
        new CustomEvent("lovemyself:journey-tab", {
          detail: { tab: item.journeyTab },
        })
      );
      return;
    }
    if (item.connectionsTab && pathname.startsWith("/connections")) {
      setConnectionsTab(item.connectionsTab);
      window.dispatchEvent(
        new CustomEvent("lovemyself:connections-tab", {
          detail: { tab: item.connectionsTab },
        })
      );
      return;
    }
    router.push(item.href);
  };
  const isSettingsActive = pathname.startsWith("/vault");
  const isAppendixActive = pathname.startsWith("/appendix");
  const sidebarCollapsed = onboarding.sidebarCollapsed;
  const sidebarShortcutLabel = isMac ? "⌘B" : "Ctrl+B";
  const mobilePageLabel = getMobilePageLabel(
    pathname,
    allSpaceRooms,
    journeyTab,
    connectionsTab
  );

  /** Single serene 4-Accordion-Room Sidebar shared by Desktop Docked, Hover Peek, and Mobile Drawer */
  const renderAccordionSidebar = (mode: "desktop" | "peek" | "mobile") => {
    const isMobile = mode === "mobile";
    const isPeek = mode === "peek";

    return (
      <div className="flex h-full w-full min-h-0 flex-col justify-between px-4 py-5">
        {/* Top Space Switcher + 4 Calm Accordion Rooms */}
        <div className="flex flex-1 min-h-0 flex-col gap-5 overflow-y-auto -mx-1 px-1">
          {/* Header: Brand Space Switcher (always accessible in both LoveMyself and LoveOurselves) + Collapse / Pin / Close */}
          <div className="flex h-10 shrink-0 items-center justify-between gap-1.5">
            <div className="min-w-0 flex-1 overflow-hidden">
              <BrandSpaceSwitcher
                space={space}
                names={names}
                compact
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
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-500/80 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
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

          {/* 4 Calm Accordion Rooms */}
          <nav aria-label={`${mode} rooms`} className="space-y-1">
            {rooms.map((room) => {
              const RoomIcon = room.icon;
              const isSingleItem = room.items.length === 1;
              const isActiveRoom = activeRoomId === room.id;
              const isExpanded = !isSingleItem && expandedRoomId === room.id;

              return (
                <div key={`${mode}-room-${space}-${room.id}`}>
                  <button
                    type="button"
                    onClick={() => handleRoomHeaderClick(room, isMobile)}
                    onMouseEnter={() => {
                      if (isSingleItem) router.prefetch(room.href);
                    }}
                    aria-expanded={isSingleItem ? undefined : isExpanded}
                    className={`group relative flex min-h-[45px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition cursor-pointer ${
                      isSingleItem && isActiveRoom
                        ? "text-zinc-50"
                        : isExpanded || isActiveRoom
                          ? "text-zinc-100 hover:bg-white/[0.04]"
                          : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                    }`}
                  >
                    {isSingleItem && isActiveRoom && (
                      <motion.span
                        layoutId={`accordion-active-item-${mode}`}
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-xl bg-white/[0.08]"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-3 min-w-0">
                      <RoomIcon
                        strokeWidth={1.6}
                        className={`h-[19px] w-[19px] shrink-0 transition-colors ${
                          isExpanded || isActiveRoom
                            ? "text-zinc-100"
                            : "text-zinc-500 group-hover:text-zinc-300"
                        }`}
                      />
                      <span className="text-[15.5px] sm:text-[16px] leading-snug font-medium truncate">
                        {room.label}
                      </span>
                    </span>

                    {!isSingleItem && (
                      <span className="relative z-10 flex items-center gap-2 shrink-0">
                        {isActiveRoom && !isExpanded && (
                          <span
                            aria-hidden
                            className="h-1.5 w-1.5 rounded-full bg-emerald-400/80"
                          />
                        )}
                        <ChevronDown
                          className={`h-3.5 w-3.5 text-zinc-500 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            isExpanded
                              ? "rotate-180 text-zinc-300"
                              : "rotate-0 group-hover:text-zinc-300"
                          }`}
                        />
                      </span>
                    )}
                  </button>

                  {!isSingleItem && (
                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.36, ease: EASE_PEACE }}
                          className="overflow-hidden"
                        >
                          <div className="ml-[20px] border-l border-[var(--border-subtle)] pl-3 pt-1 pb-2 space-y-0.5">
                            {room.items.map((item) => {
                              const ItemIcon = item.icon;
                              const active = isRoomItemActive(
                                pathname,
                                journeyTab,
                                connectionsTab,
                                item
                              );
                              return (
                                <Link
                                  key={`${mode}-${item.href}`}
                                  href={item.href}
                                  onMouseEnter={() => handleRoomItemPrefetch(item)}
                                  onFocus={() => handleRoomItemPrefetch(item)}
                                  onClick={(e) =>
                                    handleRoomItemClick(e, item, room.id, isMobile)
                                  }
                                  className={`relative group flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] sm:text-[15.5px] leading-snug transition-colors ${
                                    active
                                      ? "text-zinc-50 font-medium"
                                      : "text-zinc-300/85 hover:bg-white/[0.04] hover:text-zinc-100"
                                  }`}
                                >
                                  {active && (
                                    <motion.span
                                      layoutId={`accordion-active-item-${mode}`}
                                      transition={SPRING_PILL}
                                      className="absolute inset-0 rounded-xl bg-white/[0.08]"
                                    />
                                  )}
                                  <ItemIcon
                                    strokeWidth={1.6}
                                    className={`relative z-10 h-[17px] w-[17px] shrink-0 transition-colors ${
                                      active
                                        ? "text-zinc-100"
                                        : "text-zinc-500 group-hover:text-zinc-300"
                                    }`}
                                  />
                                  <span className="relative z-10 truncate">
                                    {item.label}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  )}
                </div>
              );
            })}

            {/* Clean Accordion Disclosure Toggle (Show all tools / Hide extra tools) */}
            {space === "myself" && (
              <div className="pt-2 mt-1 border-t border-[var(--border-subtle)]/60">
                <button
                  type="button"
                  aria-expanded={workspacePrefs.depth === "full"}
                  onClick={() => {
                    const nextDepth =
                      workspacePrefs.depth === "simple" ? "full" : "simple";
                    sfx.tick(nextDepth === "full" ? 560 : 480);
                    updateWorkspacePrefs({ depth: nextDepth });
                  }}
                  className="group w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04] transition cursor-pointer"
                >
                  <span>
                    {workspacePrefs.depth === "simple"
                      ? "Show all tools"
                      : "Hide extra tools"}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-300 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      workspacePrefs.depth === "full" ? "rotate-180" : "rotate-0"
                    }`}
                  />
                </button>
              </div>
            )}
          </nav>
        </div>

        {/* Bottom Quiet Utility Footer */}
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3.5 shrink-0">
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
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400 mirror-breathe" />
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

          {/* Primary Calm Anchor: Take a Breath (desktop sidebar only; mobile top bar always has it) */}
          {!isMobile && (
            <button
              type="button"
              onClick={() => {
                sfx.tick(480);
                closePeekImmediately();
                setPauseOpen(true);
              }}
              title="60-second breathing reset & calm scripts (Cmd+Shift+G)"
              className="w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.14] px-3.5 py-2 text-[14.5px] sm:text-[15px] text-emerald-200 transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5 font-medium whitespace-nowrap">
                <Wind strokeWidth={1.6} className="h-[18px] w-[18px] shrink-0 text-emerald-300" />
                Take a Breath
              </span>
              <span className="text-[12.5px] text-emerald-300/75 shrink-0">60s</span>
            </button>
          )}

          {isMobile && (
            <PwaDrawerBanner onDone={() => setMobileDrawerOpen(false)} />
          )}

          {/* Subdued Bottom Utility Links */}
          <div className="space-y-0.5 pt-0.5">
            {!isMobile && (
              <button
                type="button"
                onClick={() => {
                  sfx.tick(520);
                  closePeekImmediately();
                  setPaletteOpen(true);
                }}
                className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[14.5px] sm:text-[15px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Search strokeWidth={1.6} className="h-[17px] w-[17px] text-zinc-500" />
                  Search
                </span>
                <kbd className="font-mono text-[12px] text-zinc-500">
                  {isMac ? "⌘K" : "Ctrl+K"}
                </kbd>
              </button>
            )}

            <Link
              href="/appendix"
              onMouseEnter={() => router.prefetch("/appendix")}
              onClick={() => {
                sfx.tick(500);
                if (isMobile) setMobileDrawerOpen(false);
                else closePeekImmediately();
              }}
              className={`min-h-[42px] flex items-center gap-2.5 rounded-xl px-3 py-2 text-[14.5px] sm:text-[15px] transition ${
                isAppendixActive
                  ? "bg-white/[0.08] text-zinc-100 font-medium"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]"
              }`}
            >
              <BookMarked strokeWidth={1.6} className="h-[17px] w-[17px] text-zinc-500" />
              Appendix
            </Link>

            <Link
              href="/vault"
              onMouseEnter={() => router.prefetch("/vault")}
              onClick={() => {
                sfx.tick(500);
                if (isMobile) setMobileDrawerOpen(false);
                else closePeekImmediately();
              }}
              title={settingsTitle}
              className={`min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[14.5px] sm:text-[15px] transition ${
                isSettingsActive
                  ? "bg-white/[0.08] text-zinc-100 font-medium"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <SlidersHorizontal strokeWidth={1.6} className="h-[17px] w-[17px] text-zinc-500" />
                Settings
              </span>
              {settingsDotTone && (
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    settingsDotTone === "amber-pulse"
                      ? "bg-amber-400 mirror-breathe"
                      : settingsDotTone === "amber"
                        ? "bg-amber-400"
                        : "bg-emerald-400"
                  }`}
                />
              )}
            </Link>
          </div>

          {/* Quiet Status + Compact Controls Row */}
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 pl-2.5 pr-1">
            <Link
              href="/vault#sync"
              onClick={() => {
                sfx.tick(520);
                if (isMobile) setMobileDrawerOpen(false);
                else closePeekImmediately();
              }}
              title={
                cloudSyncState.enabled
                  ? cloudSyncState.status === "syncing"
                    ? "Private Sync is updating..."
                    : cloudSyncState.status === "offline"
                      ? "Offline - changes saved on this device"
                      : "Private Device Sync is active"
                  : "Set up Private Device Sync"
              }
              className="flex items-center gap-1.5 text-[11px] text-zinc-500 hover:text-zinc-200 transition truncate"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                  serverOffline
                    ? "bg-amber-400"
                    : cloudSyncState.enabled
                      ? cloudSyncState.status === "syncing"
                        ? "bg-emerald-300 mirror-breathe"
                        : cloudSyncState.status === "offline" || cloudSyncState.status === "error"
                          ? "bg-amber-400"
                          : "bg-emerald-400/90"
                      : webMode || allLocalReady
                        ? "bg-emerald-400/90"
                        : "bg-zinc-500"
                }`}
              />
              {serverOffline
                ? "Paused"
                : cloudSyncState.enabled
                  ? cloudSyncState.status === "syncing"
                    ? "Syncing"
                    : cloudSyncState.status === "offline"
                      ? "Offline"
                      : "Synced"
                  : webMode
                    ? "On-device"
                    : "Local"}
            </Link>

            <div className="flex items-center gap-0.5 shrink-0">
              <ThemePickerPopover
                themeId={themeId}
                onSelectTheme={selectTheme}
                align="left"
              />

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
          </div>
        </div>
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:rounded-full focus:bg-zinc-100 focus:text-zinc-950 focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:shadow-lg"
      >
        Skip to main content
      </a>
      <InitialLaunchSplash />
      <div
        className={`relative theme-shell-bg text-[var(--text-primary)] overflow-x-clip transition-colors duration-200 ${
          isFullHeightTalkShell ? "h-[100dvh] overflow-hidden" : "min-h-[100dvh]"
        }`}
      >
        {/* Subtle element-aware full-bleed atmospheric wash (completely silent in Air monochrome for WCAG AAA clarity) */}
        {themeMood !== "air" && (
          <div
            aria-hidden
            style={{
              background:
                themeMood === "water"
                  ? theme === "dark"
                    ? atmosphericWash([
                        { rgb: "120,178,176", peakAlpha: 0.14, at: "24% 8%", size: "62% 46%" },
                        { rgb: "72,112,152", peakAlpha: 0.18, at: "84% 92%", size: "58% 44%" },
                      ])
                    : atmosphericWash([
                        { rgb: "146,196,204", peakAlpha: 0.28, at: "24% 6%", size: "62% 46%" },
                        { rgb: "152,184,212", peakAlpha: 0.24, at: "84% 92%", size: "58% 44%" },
                      ])
                  : themeMood === "earth"
                    ? theme === "dark"
                      ? atmosphericWash([
                          { rgb: "122,180,130", peakAlpha: 0.11, at: "26% 8%", size: "64% 48%" },
                          { rgb: "152,176,126", peakAlpha: 0.08, at: "82% 90%", size: "58% 44%" },
                        ])
                      : atmosphericWash([
                          { rgb: "146,188,150", peakAlpha: 0.20, at: "26% 6%", size: "64% 48%" },
                          { rgb: "184,202,162", peakAlpha: 0.16, at: "84% 92%", size: "58% 44%" },
                        ])
                    : space === "ourselves"
                      ? theme === "dark"
                        ? atmosphericWash([
                            { rgb: "207,163,151", peakAlpha: 0.065, at: "24% 8%", size: "64% 48%" },
                            { rgb: "153,167,141", peakAlpha: 0.045, at: "84% 92%", size: "58% 46%" },
                          ])
                        : atmosphericWash([
                            { rgb: "207,163,151", peakAlpha: 0.18, at: "24% 8%", size: "64% 48%" },
                            { rgb: "153,167,141", peakAlpha: 0.14, at: "84% 92%", size: "58% 46%" },
                          ])
                      : theme === "dark"
                        ? atmosphericWash([
                            { rgb: "196,152,98", peakAlpha: 0.085, at: "24% 8%", size: "64% 48%" },
                            { rgb: "153,167,141", peakAlpha: 0.045, at: "84% 92%", size: "58% 46%" },
                          ])
                        : atmosphericWash([
                            { rgb: "219,187,138", peakAlpha: 0.20, at: "24% 8%", size: "64% 48%" },
                            { rgb: "153,167,141", peakAlpha: 0.14, at: "84% 92%", size: "58% 46%" },
                          ]),
            }}
            className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-500"
          />
        )}

        <div
          className={`relative z-10 flex w-full ${
            isFullHeightTalkShell ? "h-[100dvh]" : "min-h-[100dvh]"
          }`}
        >
          {/* ==================== DESKTOP 4-ACCORDION-ROOM SIDEBAR (lg+) ==================== */}
          {isDesktop && (
            <div
              className={`hidden lg:block sticky top-0 h-screen shrink-0 z-40 overflow-hidden transition-[width] duration-[380ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
                sidebarCollapsed ? "lg:w-0" : "lg:w-[256px]"
              }`}
            >
              <aside
                aria-label="Primary navigation"
                aria-hidden={sidebarCollapsed}
                className={`theme-sidebar-surface h-full w-[256px] border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-[transform,opacity,visibility,background-color,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  sidebarCollapsed
                    ? "-translate-x-3 opacity-0 invisible pointer-events-none"
                    : "translate-x-0 opacity-100 visible"
                }`}
              >
                {renderAccordionSidebar("desktop")}
              </aside>
            </div>
          )}

          {/* Invisible Left-Edge Hover Hotspot when Desktop Sidebar is Hidden */}
          {isDesktop && sidebarCollapsed && (
            <div
              aria-hidden
              onPointerEnter={schedulePeekOpen}
              onPointerLeave={schedulePeekClose}
              className="hidden lg:block fixed inset-y-0 left-0 w-4 z-40"
            />
          )}

          {/* Whisper-Subtle Floating Expand Button when Desktop Sidebar is Hidden */}
          <AnimatePresence>
            {isDesktop && sidebarCollapsed && !sidebarPeekOpen && (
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

          {/* Compact Floating Accordion Hover Peek */}
          <AnimatePresence>
            {isDesktop && sidebarCollapsed && sidebarPeekOpen && (
              <motion.aside
                aria-label="Quick navigation sidebar"
                initial={{ opacity: 0, x: -16, scale: 0.985 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -14, scale: 0.985 }}
                transition={{ duration: 0.34, ease: EASE_PEACE }}
                onPointerEnter={keepPeekAlive}
                onPointerLeave={schedulePeekClose}
                className="hidden lg:flex fixed top-3.5 bottom-3.5 left-3 z-50 w-[256px] max-h-[calc(100vh-1.75rem)] rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-sidebar)]/95 backdrop-blur-2xl shadow-[0_22px_56px_-14px_rgba(0,0,0,0.48)] overflow-hidden"
              >
                {renderAccordionSidebar("peek")}
              </motion.aside>
            )}
          </AnimatePresence>

          {/* ==================== MAIN CONTENT COLUMN (Zero Top Tabs, Zero Bottom Bar) ==================== */}
          <div
            className={`relative z-10 flex-1 min-w-0 flex flex-col ${
              isFullHeightTalkShell ? "h-[100dvh] overflow-hidden" : "min-h-[100dvh]"
            }`}
          >
            {/* Mobile & Narrow Window Minimal Header (< lg) */}
            <header className="pwa-no-select flex lg:hidden sticky top-0 z-40 shrink-0 min-h-[3.5rem] pt-[env(safe-area-inset-top)] items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/95 backdrop-blur-md px-3">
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
                {activeRoom && activeRoom.items.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.tick(520);
                      setMobileRoomSheetId((prev) =>
                        prev === activeRoom.id ? null : activeRoom.id
                      );
                    }}
                    className="flex items-center gap-1.5 min-w-0 rounded-xl px-1.5 py-1 hover:bg-white/[0.05] transition cursor-pointer"
                    aria-label={`Switch page in ${activeRoom.label}`}
                  >
                    {space === "ourselves" ? (
                      <OurselvesVennMark compact />
                    ) : (
                      <MyselfLogoMark compact />
                    )}
                    <span className="text-sm font-medium text-zinc-100 truncate">
                      {mobilePageLabel}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                  </button>
                ) : (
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
                )}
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                  aria-label="Open quick search"
                  title="Search"
                >
                  <Search className="h-4 w-4" />
                </button>
              </div>
            </header>

            {!IS_WEB_RUNTIME &&
              (offlineState.status !== "online" ||
                offlineState.pendingCount > 0 ||
                offlineState.lastSyncedCount > 0 ||
                troubleshootOpen) && (
                <OfflineBanner
                  troubleshootOpen={troubleshootOpen}
                  onCloseTroubleshoot={() => setTroubleshootOpen(false)}
                  onOpenTroubleshoot={() => setTroubleshootOpen(true)}
                />
              )}

            <main
              id="main-content"
              tabIndex={-1}
              className={`relative z-10 flex-1 min-w-0 focus:outline-none ${
                isFullHeightTalkShell
                  ? "min-h-0 flex flex-col overflow-hidden pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0"
                  : pathname.startsWith("/pair")
                    ? "pb-12 md:pb-16"
                    : "pb-[calc(6.25rem+env(safe-area-inset-bottom))] lg:pb-16"
              }`}
            >
              <RouteContentFrame
                pathname={pathname}
                isTalkRoute={isFullHeightTalkShell}
                sidebarCollapsed={sidebarCollapsed}
              >
                {children}
              </RouteContentFrame>
            </main>

            {/* Mobile Thumb-Zone Bottom Tab Bar (< lg, hidden only on /pair) */}
            {!pathname.startsWith("/pair") && (() => {
              const mobileRooms = rooms.slice(0, 5);
              return (
              <nav
                aria-label="Mobile rooms"
                className="pwa-no-select lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/96 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
              >
                <div
                  style={{
                    gridTemplateColumns: `repeat(${mobileRooms.length}, minmax(0, 1fr))`,
                  }}
                  className="grid items-stretch px-1.5 py-1.5 max-w-lg mx-auto"
                >
                  {mobileRooms.map((room) => {
                    const RoomIcon = room.icon;
                    const isRoomActive = activeRoomId === room.id;
                    const hasSubPages = room.items.length > 1;
                    const shortLabel =
                      room.label === "Connections" ? "Connect" : room.label;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => {
                          if (isRoomActive && hasSubPages) {
                            sfx.tick(520);
                            setMobileRoomSheetId((prev) =>
                              prev === room.id ? null : room.id
                            );
                          } else {
                            setMobileRoomSheetId(null);
                            navigateMobileRoomItem(room.items[0], room.id);
                          }
                        }}
                        aria-current={isRoomActive ? "page" : undefined}
                        className={`relative flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 px-1 transition cursor-pointer ${
                          isRoomActive
                            ? "text-zinc-50"
                            : "text-zinc-500 hover:text-zinc-200"
                        }`}
                      >
                        {isRoomActive && (
                          <motion.span
                            layoutId="mobile-bottom-tab-pill"
                            transition={SPRING_PILL}
                            className="absolute inset-x-1.5 inset-y-0.5 rounded-2xl bg-white/[0.08] border border-white/[0.06]"
                          />
                        )}
                        <span className="relative z-10 flex items-center justify-center">
                          <RoomIcon
                            className={`h-[18px] w-[18px] ${
                              isRoomActive ? "text-zinc-100" : "text-zinc-500"
                            }`}
                          />
                        </span>
                        <span className="relative z-10 mobile-nav-label font-medium tracking-tight whitespace-nowrap">
                          {shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </nav>
              );
            })()}
          </div>
        </div>

        {/* ==================== MOBILE ROOM SUB-PAGE BOTTOM SHEET (< lg) ==================== */}
        {mounted &&
          createPortal(
            <AnimatePresence>
              {mobileRoomSheetId && (() => {
                const sheetRoom = rooms.find((r) => r.id === mobileRoomSheetId);
                if (!sheetRoom || sheetRoom.items.length <= 1) return null;
                return (
                  <div className="fixed inset-0 z-[94] lg:hidden flex items-end justify-center">
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={TRANSITION_BACKDROP}
                      onClick={() => {
                        setMobileRoomSheetId(null);
                        sfx.tick(440);
                      }}
                      className="fixed inset-0 bg-black/55 backdrop-blur-sm"
                    />
                    <motion.div
                      role="dialog"
                      aria-modal="true"
                      aria-label={`${sheetRoom.label} pages`}
                      initial={{ y: "100%" }}
                      animate={{ y: 0 }}
                      exit={{ y: "100%" }}
                      drag="y"
                      dragConstraints={{ top: 0, bottom: 0 }}
                      dragElastic={{ top: 0, bottom: 0.45 }}
                      onDragEnd={(_, info) => {
                        if (info.offset.y > 70 || info.velocity.y > 400) {
                          setMobileRoomSheetId(null);
                          sfx.tick(440);
                        }
                      }}
                      transition={{ duration: 0.34, ease: EASE_PEACE }}
                      className="pwa-no-select relative z-10 w-full max-w-lg rounded-t-3xl border-t border-x border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl space-y-3"
                    >
                      <div className="mx-auto h-1 w-10 rounded-full bg-white/[0.16]" aria-hidden />
                      <div className="flex items-center justify-between px-1.5">
                        <span className="font-serif-soft text-lg text-zinc-100">
                          {sheetRoom.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setMobileRoomSheetId(null)}
                          aria-label="Close menu"
                          className="rounded-full p-1.5 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="space-y-1">
                        {sheetRoom.items.map((item) => {
                          const ItemIcon = item.icon;
                          const active = isRoomItemActive(pathname, journeyTab, connectionsTab, item);
                          return (
                            <button
                              key={item.href}
                              type="button"
                              onClick={() => {
                                setMobileRoomSheetId(null);
                                navigateMobileRoomItem(item, sheetRoom.id);
                              }}
                              className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm transition cursor-pointer ${
                                active
                                  ? "bg-white/[0.09] text-zinc-50 font-medium border border-[var(--border-strong)]"
                                  : "text-zinc-300 hover:bg-white/[0.05] border border-transparent"
                              }`}
                            >
                              <span className="flex items-center gap-3">
                                <ItemIcon
                                  className={`h-4.5 w-4.5 ${
                                    active ? "text-emerald-300" : "text-zinc-400"
                                  }`}
                                />
                                {item.label}
                              </span>
                              {active && (
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  </div>
                );
              })()}
            </AnimatePresence>,
            document.body
          )}

        {/* ==================== MOBILE ACCORDION SLIDE-OVER DRAWER (< lg) ==================== */}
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
                    aria-label="Mobile navigation"
                    initial={{ x: "-100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "-100%" }}
                    drag="x"
                    dragDirectionLock
                    dragConstraints={{ left: -320, right: 0 }}
                    dragElastic={{ left: 0.08, right: 0.04 }}
                    onDragEnd={(_, info) => {
                      if (info.offset.x < -72 || info.velocity.x < -380) {
                        setMobileDrawerOpen(false);
                        sfx.tick(440);
                      }
                    }}
                    transition={{ duration: 0.38, ease: EASE_PEACE }}
                    className="fixed inset-y-0 left-0 flex w-[84vw] max-w-[300px] border-r border-[var(--border-strong)] bg-[var(--bg-sidebar)] shadow-2xl"
                  >
                    {renderAccordionSidebar("mobile")}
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
            themeId={themeId}
            onToggleTheme={toggleTheme}
            onSelectTheme={selectTheme}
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

        {mounted && lockConfig?.enabled && (
          <PrivacyLockScreen
            open={isLocked}
            config={lockConfig}
            onUnlocked={() => setIsLocked(false)}
            onOpenPause={() => setPauseOpen(true)}
          />
        )}

        {mounted && !isLocked && <StorageWarningToast />}
        {mounted && !isLocked && <CalmToastHost />}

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
