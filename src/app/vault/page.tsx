"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  FileJson,
  FileText,
  Flame,
  FolderLock,
  HardDrive,
  HeartHandshake,
  Lock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Type,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import type { BiometricRecord, LocalSettings } from "@/types/mirror";
import {
  DEFAULT_WORKSPACE_PREFS,
  getWorkspacePrefs,
  subscribeWorkspacePrefs,
  updateWorkspacePrefs,
  type WorkspacePrefs,
} from "@/lib/workspacePrefs";

const CloudSyncCard = dynamic(
  () => import("@/components/CloudSyncCard").then((m) => m.CloudSyncCard),
  {
    ssr: false,
    loading: () => <div className="h-56 rounded-3xl mirror-shimmer" />,
  }
);
const EncryptedSyncCard = dynamic(
  () => import("@/components/EncryptedSyncCard").then((m) => m.EncryptedSyncCard),
  {
    ssr: false,
    loading: () => <div className="h-56 rounded-3xl mirror-shimmer" />,
  }
);
const AppUpdateCard = dynamic(
  () => import("@/components/AppUpdateCard").then((m) => m.AppUpdateCard),
  {
    ssr: false,
    loading: () => <div className="h-32 rounded-3xl mirror-shimmer" />,
  }
);
const PrivacyLockCard = dynamic(
  () => import("@/components/PrivacyLockCard").then((m) => m.PrivacyLockCard),
  {
    ssr: false,
    loading: () => <div className="h-28 rounded-3xl mirror-shimmer" />,
  }
);
const EmberBurnEraseModal = dynamic(
  () =>
    import("@/components/EmberBurnEraseModal").then(
      (m) => m.EmberBurnEraseModal
    ),
  { ssr: false }
);
const StorageHealthCard = dynamic(
  () => import("@/components/StorageHealthCard").then((m) => m.StorageHealthCard),
  {
    ssr: false,
    loading: () => <div className="h-44 rounded-3xl mirror-shimmer" />,
  }
);
const CouplesSpacesCard = dynamic(
  () => import("@/components/CouplesSpacesCard").then((m) => m.CouplesSpacesCard),
  {
    ssr: false,
    loading: () => <div className="h-48 rounded-3xl mirror-shimmer" />,
  }
);
const PwaInstallCard = dynamic(
  () => import("@/components/PwaInstallCard").then((m) => m.PwaInstallCard),
  {
    ssr: false,
    loading: () => <div className="h-32 rounded-3xl mirror-shimmer" />,
  }
);
import {
  getPersonalNames,
  subscribePersonalNames,
} from "@/lib/appSpace";
import { syncPersonalNamesEverywhere } from "@/lib/couplesStore";
import { getLocalDateKey } from "@/lib/dateUtils";
import { handleActionModEnter } from "@/lib/keyboardShortcuts";
import { SPRING_PILL, TRANSITION_TAB } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import {
  DEFAULT_FONT_SCALE,
  FONT_SCALE_OPTIONS,
  getFontScale,
  setFontScale,
  type FontScaleId,
} from "@/lib/fontScale";
import {
  DEFAULT_THEME_ID,
  applyThemeId,
  getThemeMeta,
  readDomThemeId,
  subscribeThemeChange,
  type ThemeId,
} from "@/lib/theme";
import { ThemeSettingsCard } from "@/components/ThemePickerPopover";
import { getOuraEnabled, setOuraEnabled } from "@/lib/ouraPreference";
import { openWelcomeTour } from "@/lib/onboarding";
import {
  isWebMode,
  webBuildExport,
  webImportBiometrics,
  webListBiometrics,
  webWipeAllData,
} from "@/lib/webStore";

type SettingsSectionId =
  | "general"
  | "spaces"
  | "privacy"
  | "data"
  | "integrations";

interface SettingsNavItem {
  id: SettingsSectionId;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SETTINGS_NAV: SettingsNavItem[] = [
  {
    id: "general",
    label: "General",
    hint: "Name, text & guides",
    icon: UserRound,
  },
  {
    id: "spaces",
    label: "Spaces",
    hint: "LoveOurselves",
    icon: HeartHandshake,
  },
  {
    id: "privacy",
    label: "Privacy & Sync",
    hint: "Lock & devices",
    icon: Lock,
  },
  {
    id: "data",
    label: "Data & Storage",
    hint: "Health & backups",
    icon: HardDrive,
  },
  {
    id: "integrations",
    label: "Devices & AI",
    hint: "Oura, AI & updates",
    icon: Cpu,
  },
];

const HASH_TO_SECTION: Record<string, SettingsSectionId> = {
  names: "general",
  "text-size": "general",
  "install-app": "general",
  navigation: "general",
  spaces: "spaces",
  "privacy-lock": "privacy",
  sync: "privacy",
  storage: "data",
  backups: "data",
  oura: "integrations",
  engines: "integrations",
  updates: "integrations",
};

const VALID_SECTIONS = new Set<SettingsSectionId>(
  SETTINGS_NAV.map((item) => item.id)
);

const SECTION_ORDER: Record<SettingsSectionId, number> = {
  general: 0,
  spaces: 1,
  privacy: 2,
  data: 3,
  integrations: 4,
};

interface HealthInfo {
  ollama: {
    reachable: boolean;
    baseUrl: string;
    configuredModel: string;
    availableModels: string[];
    modelInstalled: boolean;
    error?: string;
  };
  whisper: {
    binaryAvailable: boolean;
    binaryPath: string;
    modelAvailable: boolean;
    modelPath: string;
    ffmpegAvailable: boolean;
    ready: boolean;
  };
  storage: {
    dataDir: string;
    dbPath: string;
    mediaDir: string;
    modelsDir: string;
    exportsDir: string;
    dbBytes: number;
    mediaFiles: number;
    mediaBytes: number;
    demoCount: number;
    totalCheckIns: number;
    totalBiometrics: number;
  };
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const prefetchedSections = new Set<SettingsSectionId>();
function prefetchSectionChunk(id: SettingsSectionId) {
  if (prefetchedSections.has(id)) return;
  prefetchedSections.add(id);
  if (id === "spaces") {
    void import("@/components/CouplesSpacesCard");
  } else if (id === "privacy") {
    void import("@/components/PrivacyLockCard");
    void import("@/components/EncryptedSyncCard");
  } else if (id === "data") {
    void import("@/components/StorageHealthCard");
  } else if (id === "integrations") {
    void import("@/components/AppUpdateCard");
  }
}

export default function VaultPage() {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>("general");
  const [sectionDir, setSectionDir] = useState<1 | -1>(1);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [workspacePrefs, setWorkspacePrefs] = useState<WorkspacePrefs>(
    DEFAULT_WORKSPACE_PREFS
  );

  useEffect(() => {
    setWorkspacePrefs(getWorkspacePrefs());
    return subscribeWorkspacePrefs(setWorkspacePrefs);
  }, []);
  const [settings, setSettings] = useState<LocalSettings | null>(null);
  const [biometrics, setBiometrics] = useState<BiometricRecord[]>([]);
  const [sampleCsv, setSampleCsv] = useState("");
  const [biometricsLoaded, setBiometricsLoaded] = useState(false);

  const [myName, setMyName] = useState("");
  const [partnerName, setPartnerName] = useState("");
  const [fontScale, setFontScaleState] = useState<FontScaleId>(DEFAULT_FONT_SCALE);
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [isMac, setIsMac] = useState(true);
  const [updateCount, setUpdateCount] = useState(0);
  const [ouraEnabled, setOuraEnabledState] = useState(false);
  const [ouraText, setOuraText] = useState("");
  const [ouraFormat, setOuraFormat] = useState<"csv" | "json">("csv");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Manual biometric quick-entry
  const [manualDate, setManualDate] = useState(() => getLocalDateKey());
  const [manualSleep, setManualSleep] = useState("80");
  const [manualHrv, setManualHrv] = useState("52");
  const [manualReadiness, setManualReadiness] = useState("79");

  // Secure wipe & progressive disclosure for technical/destructive controls
  const [wipePhrase, setWipePhrase] = useState("");
  const [showAdvancedEngines, setShowAdvancedEngines] = useState(false);
  const [showDangerZone, setShowDangerZone] = useState(false);
  const [sessionBackupAt, setSessionBackupAt] = useState<string | null>(null);
  const [burnModalOpen, setBurnModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedAt = window.sessionStorage.getItem(
        "lovemyself_session_backup_at_v1"
      );
      if (savedAt) setSessionBackupAt(savedAt);
    } catch {
      // ignore
    }
  }, []);

  const recordSessionBackup = useCallback(() => {
    const nowIso = new Date().toISOString();
    setSessionBackupAt(nowIso);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem("lovemyself_session_backup_at_v1", nowIso);
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    setThemeId(readDomThemeId());
    return subscribeThemeChange((meta) => setThemeId(meta.id));
  }, []);

  const webMode = isWebMode();

  const scrollToAnchor = useCallback((anchorId: string) => {
    if (typeof document === "undefined" || !anchorId) return;
    let attempts = 0;
    const tryScroll = () => {
      const el = document.getElementById(anchorId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      attempts += 1;
      if (attempts < 10) {
        setTimeout(tryScroll, 80);
      }
    };
    setTimeout(tryScroll, 50);
  }, []);

  const syncFromLocation = useCallback(() => {
    if (typeof window === "undefined") return;
    const rawHash = window.location.hash.replace(/^#/, "").trim().toLowerCase();
    if (rawHash && HASH_TO_SECTION[rawHash]) {
      const targetSection = HASH_TO_SECTION[rawHash];
      setActiveSection(targetSection);
      scrollToAnchor(rawHash);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const sectionParam = (params.get("section") || "").trim().toLowerCase() as SettingsSectionId;
    if (VALID_SECTIONS.has(sectionParam)) {
      setActiveSection(sectionParam);
    }
  }, [scrollToAnchor]);

  const loadHealth = useCallback(async () => {
    if (webMode) return;
    try {
      const res = await fetch("/api/health");
      if (res.ok) setHealth(await res.json());
    } catch {
      // ignore offline
    }
  }, [webMode]);

  const loadEngineSettings = useCallback(async () => {
    if (webMode) return;
    try {
      const res = await fetch("/api/settings");
      if (res.ok) setSettings((await res.json()).settings);
    } catch {
      // ignore offline
    }
  }, [webMode]);

  const loadBiometrics = useCallback(async () => {
    if (webMode) {
      const bd = webListBiometrics();
      setBiometrics(bd.biometrics);
      setSampleCsv(bd.sampleCsv);
      setBiometricsLoaded(true);
      return;
    }
    try {
      const bRes = await fetch("/api/biometrics");
      if (bRes.ok) {
        const bd = await bRes.json();
        setBiometrics(bd.biometrics || []);
        setSampleCsv(bd.sampleCsv || "");
        setBiometricsLoaded(true);
      }
    } catch {
      // ignore offline
    }
  }, [webMode]);

  const loadAll = useCallback(async () => {
    await Promise.all([
      loadHealth(),
      activeSection === "integrations" ? loadEngineSettings() : Promise.resolve(),
      activeSection === "integrations" && ouraEnabled
        ? loadBiometrics()
        : Promise.resolve(),
    ]);
  }, [activeSection, ouraEnabled, loadHealth, loadEngineSettings, loadBiometrics]);

  useEffect(() => {
    setIsMac(
      typeof navigator !== "undefined" &&
        /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
    );
    const initialNames = getPersonalNames();
    setMyName(initialNames.myName);
    setPartnerName(initialNames.partnerName);
    const unsubNames = subscribePersonalNames((n) => {
      setMyName(n.myName);
      setPartnerName(n.partnerName);
    });
    setFontScaleState(getFontScale());
    setOuraEnabledState(getOuraEnabled());
    syncFromLocation();
    void loadHealth();

    const onUpdateInfo = (ev: Event) => {
      const detail = (ev as CustomEvent<{ behindCount?: number }>).detail;
      if (typeof detail?.behindCount === "number") {
        setUpdateCount(detail.behindCount);
      }
    };
    window.addEventListener("lovemyself:update-info", onUpdateInfo);
    try {
      const cachedRaw = window.sessionStorage.getItem("lovemyself_update_check_v1");
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as { behindCount?: number };
        if (typeof cached.behindCount === "number") {
          setUpdateCount(cached.behindCount);
        }
      }
    } catch {
      // ignore
    }

    window.addEventListener("hashchange", syncFromLocation);
    return () => {
      unsubNames();
      window.removeEventListener("lovemyself:update-info", onUpdateInfo);
      window.removeEventListener("hashchange", syncFromLocation);
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, [loadHealth, syncFromLocation]);

  // Lazy-fetch local engine settings & biometrics only when Devices & AI is open
  useEffect(() => {
    if (activeSection !== "integrations") return;
    if (!webMode && !settings) {
      void loadEngineSettings();
    }
    if (ouraEnabled && !biometricsLoaded) {
      void loadBiometrics();
    }
  }, [
    activeSection,
    webMode,
    settings,
    ouraEnabled,
    biometricsLoaded,
    loadEngineSettings,
    loadBiometrics,
  ]);

  const selectSection = useCallback((id: SettingsSectionId) => {
    setActiveSection((prev) => {
      setSectionDir(SECTION_ORDER[id] >= SECTION_ORDER[prev] ? 1 : -1);
      return id;
    });
    sfx.tick(520);
    if (typeof window !== "undefined") {
      const nextUrl = id === "general" ? "/vault" : `/vault?section=${id}`;
      window.history.replaceState(null, "", nextUrl);
    }
  }, []);

  const flash = useCallback((msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
    sfx.chime();
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => {
      setStatusMsg(null);
    }, 4500);
  }, []);

  const handleSaveNames = async (e: React.FormEvent) => {
    e.preventDefault();
    await syncPersonalNamesEverywhere(
      { myName, partnerName },
      { updatePartner: false }
    );
    flash("Saved your preferred name privately on this device.");
  };

  const handleFontScaleChange = (next: FontScaleId) => {
    setFontScaleState(next);
    setFontScale(next);
    sfx.tick(560);
  };

  const toggleOura = () => {
    const next = !ouraEnabled;
    setOuraEnabledState(next);
    setOuraEnabled(next);
    sfx.tick(next ? 600 : 460);
    if (next && !biometricsLoaded) {
      void loadBiometrics();
    }
  };

  const handleOuraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const fmt = file.name.toLowerCase().endsWith(".json") ? "json" : "csv";
    setOuraFormat(fmt);
    setOuraText(text);
    sfx.tick(560);
  };

  const importOura = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (webMode) {
        const data = webImportBiometrics({ format: ouraFormat, content: ouraText });
        setBiometrics(data.biometrics);
        setOuraText("");
        flash(
          `Imported ${data.importedCount} sleep/recovery day(s) privately on this device.`
        );
        return;
      }
      const res = await fetch("/api/biometrics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: ouraFormat, content: ouraText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      setBiometrics(data.biometrics);
      setOuraText("");
      flash(`Imported ${data.importedCount} Oura biometric day(s) to your device.`);
      void loadHealth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  const saveManualBio = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (webMode) {
        const data = webImportBiometrics({
          format: "manual",
          manual: {
            date: manualDate,
            sleepScore: Number(manualSleep) || null,
            readinessScore: Number(manualReadiness) || null,
            hrvMs: Number(manualHrv) || null,
          },
        });
        setBiometrics(data.biometrics);
        flash(`Saved sleep & HRV for ${manualDate} privately on this device.`);
        return;
      }
      const res = await fetch("/api/biometrics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: "manual",
          manual: {
            date: manualDate,
            sleepScore: Number(manualSleep) || null,
            readinessScore: Number(manualReadiness) || null,
            hrvMs: Number(manualHrv) || null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setBiometrics(data.biometrics);
      flash(`Saved biometric day ${manualDate}.`);
      void loadHealth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");
      setSettings(data.settings);
      flash("Local engine configuration saved and verified.");
      void loadHealth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setBusy(false);
    }
  };

  const triggerWebDownload = (format: "json" | "markdown") => {
    const { filename, mime, content } = webBuildExport(format);
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    recordSessionBackup();
    sfx.tick(600);
  };

  const triggerSessionBackup = () => {
    if (webMode) {
      triggerWebDownload("json");
      flash("Backup saved to your device. Erase option unlocked.");
      return;
    }
    const a = document.createElement("a");
    a.href = "/api/sovereignty/export?format=json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    recordSessionBackup();
    sfx.tick(600);
    flash("Backup saved to your device. Erase option unlocked.");
  };

  const handleImportJsonBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const rawText = await file.text();
      const { importPlainJsonBackup } = await import("@/lib/encryptedSync");
      const counts = await importPlainJsonBackup(rawText);
      const totalAdded =
        counts.checkIns +
        counts.assessments +
        counts.wins +
        counts.epiphanies +
        counts.patterns +
        counts.practiceSessions +
        (counts.connections ?? 0) +
        (counts.bookmarks ?? 0) +
        counts.couplesPulses +
        counts.couplesAssessments +
        counts.couplesAppreciations +
        counts.couplesLoops +
        counts.couplesPassReveals +
        counts.couplesPractice;
      const extras = [
        counts.yearbookUpdated ? "Yearbook" : "",
        counts.flashcardsUpdated ? "Practice Deck" : "",
      ].filter(Boolean);
      if (totalAdded > 0 || extras.length > 0) {
        const extraSuffix = extras.length > 0 ? ` (plus ${extras.join(" & ")})` : "";
        flash(
          `Restored ${totalAdded} item${totalAdded === 1 ? "" : "s"}${extraSuffix} from your JSON backup.`
        );
      } else {
        flash("Backup checked - all entries in this file are already saved here.");
      }
      void loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not import JSON backup.");
    } finally {
      setBusy(false);
    }
  };

  const runManage = async (
    action: "clear_demo" | "seed_demo" | "secure_wipe"
  ): Promise<boolean> => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (webMode && action === "secure_wipe") {
        if (wipePhrase !== "WIPE MIRROR") {
          throw new Error('Type "WIPE MIRROR" to confirm.');
        }
        webWipeAllData();
        setWipePhrase("");
        flash("All data stored in this browser has been erased.");
        void loadAll();
        return true;
      }
      const res = await fetch("/api/sovereignty/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          confirmPhrase: action === "secure_wipe" ? wipePhrase : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      if (action === "secure_wipe") {
        // Also clear browser-side offline caches, names, and LoveOurselves snapshot
        webWipeAllData();
      }
      setWipePhrase("");
      flash(data.message);
      void loadAll();
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const localAiReady = useMemo(
    () =>
      Boolean(
        health?.ollama.reachable &&
          health.ollama.modelInstalled &&
          health.whisper.ready
      ),
    [health]
  );

  const activeNavMeta = useMemo(
    () => SETTINGS_NAV.find((item) => item.id === activeSection) || SETTINGS_NAV[0],
    [activeSection]
  );

  const modKey = isMac ? "⌘" : "Ctrl+";

  const handleNavKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const isNext = e.key === "ArrowDown" || e.key === "ArrowRight";
    const isPrev = e.key === "ArrowUp" || e.key === "ArrowLeft";
    if (!isNext && !isPrev) return;
    e.preventDefault();
    const nextIdx = isNext
      ? (idx + 1) % SETTINGS_NAV.length
      : (idx - 1 + SETTINGS_NAV.length) % SETTINGS_NAV.length;
    const nextItem = SETTINGS_NAV[nextIdx];
    selectSection(nextItem.id);
    document.getElementById(`settings-tab-${nextItem.id}`)?.focus();
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Calm Header */}
      <PageHeader
        eyebrow="Preferences & Privacy"
        title="Settings"
        subtitle="Private by default on this device. Optional encrypted sync is always in your control."
      />

      {/* Gentle Dismissible Status / Error Feedback */}
      <AnimatePresence initial={false}>
        {statusMsg && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TRANSITION_TAB}
            className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {statusMsg}
            </span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              aria-label="Dismiss notice"
              className="rounded-lg p-1 text-emerald-200/70 hover:text-emerald-100 hover:bg-white/[0.06] transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TRANSITION_TAB}
            className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="rounded-lg p-1 text-rose-200/70 hover:text-rose-100 hover:bg-white/[0.06] transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Master / Detail Settings Layout */}
      <div className="grid grid-cols-1 md:grid-cols-[248px_minmax(0,1fr)] lg:grid-cols-[264px_minmax(0,1fr)] gap-6 lg:gap-8 items-start">
        {/* Master Category Rail (sticky on desktop, clean wrapped pills on mobile so zero tabs hide off-screen) */}
        <nav
          aria-label="Settings sections"
          role="tablist"
          className="md:sticky md:top-8 flex flex-wrap md:flex-col gap-1.5 pb-1 md:pb-0"
        >
          {SETTINGS_NAV.map((item, idx) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const showUpdateBadge = item.id === "integrations" && !webMode && updateCount > 0;
            const showAiDot =
              item.id === "integrations" && !webMode && !showUpdateBadge && Boolean(health);

            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`settings-tab-${item.id}`}
                aria-selected={active}
                aria-controls={`settings-panel-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => selectSection(item.id)}
                onKeyDown={(e) => handleNavKeyDown(e, idx)}
                onMouseEnter={() => prefetchSectionChunk(item.id)}
                onFocus={() => prefetchSectionChunk(item.id)}
                className={`relative group md:w-full flex items-center gap-2 md:gap-3 rounded-2xl px-3 py-2 md:px-3.5 md:py-2.5 text-left transition-colors cursor-pointer ${
                  active
                    ? "text-zinc-50"
                    : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settings-rail-active"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-2xl border border-[var(--border-strong)] bg-white/[0.07]"
                  />
                )}
                <span
                  className={`relative z-10 flex h-7 w-7 md:h-8 md:w-8 shrink-0 items-center justify-center rounded-xl transition ${
                    active
                      ? "bg-white/[0.09] text-zinc-100"
                      : "bg-white/[0.03] text-zinc-500 group-hover:text-zinc-300"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="relative z-10 min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-medium truncate">
                      {item.label}
                    </span>
                    {showUpdateBadge ? (
                      <span className="rounded-full bg-emerald-500/15 border border-emerald-400/25 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 shrink-0">
                        {updateCount}
                      </span>
                    ) : showAiDot ? (
                      <span
                        title={localAiReady ? "Local AI ready" : "Local AI needs attention"}
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                          localAiReady ? "bg-emerald-400" : "bg-amber-400/80"
                        }`}
                      />
                    ) : null}
                  </div>
                  <div className="hidden md:block text-[11px] text-zinc-500 truncate mt-0.5">
                    {item.hint}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Detail View */}
        <div
          role="tabpanel"
          id={`settings-panel-${activeSection}`}
          aria-labelledby={`settings-tab-${activeSection}`}
          className="min-w-0"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: sectionDir * 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: sectionDir * -5 }}
              transition={TRANSITION_TAB}
              className="space-y-6"
            >
              {/* 1. GENERAL: Name, Text Size, Navigation & Welcome Tour */}
              {activeSection === "general" && (
                <>
                  {/* Preferred First Name */}
                  <section id="names" className="mirror-card rounded-3xl p-6 space-y-5 scroll-mt-8">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 shrink-0">
                        <UserRound className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="font-serif-soft text-lg text-zinc-100">
                          Your Name
                        </h2>
                        <p className="text-xs text-zinc-400">
                          Optional - personalizes greetings in LoveMyself and your label across shared spaces.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleSaveNames} className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                        <label className="space-y-1.5 block flex-1 max-w-sm">
                          <span className="text-xs text-zinc-400">
                            Your first name (LoveMyself)
                          </span>
                          <input
                            type="text"
                            value={myName}
                            onChange={(e) => setMyName(e.target.value)}
                            placeholder="e.g., Sam"
                            maxLength={32}
                            className="mirror-input w-full rounded-2xl px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                          />
                        </label>
                        <button
                          type="submit"
                          className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer shrink-0 self-start sm:self-end"
                        >
                          Save name
                        </button>
                      </div>
                    </form>
                  </section>

                  {/* Theme & Atmosphere */}
                  <ThemeSettingsCard
                    themeId={themeId}
                    onSelectTheme={(nextId) => {
                      const meta = getThemeMeta(nextId);
                      sfx.tick(meta.polarity === "light" ? 620 : 480);
                      applyThemeId(nextId, {
                        animate: true,
                        onCommit: (committed) => setThemeId(committed.id),
                      });
                    }}
                  />

                  {/* Text Size / Reading Comfort */}
                  <section
                    id="text-size"
                    className="mirror-card rounded-3xl p-6 space-y-5 scroll-mt-8"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/12 text-amber-300 shrink-0">
                        <Type className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="font-serif-soft text-lg text-zinc-100">
                          Text Size
                        </h2>
                        <p className="text-xs text-zinc-400">
                          Adjust default reading scale across every screen - changes apply right away.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {FONT_SCALE_OPTIONS.map((opt) => {
                        const active = fontScale === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleFontScaleChange(opt.id)}
                            className={`rounded-2xl border px-3.5 py-3 text-left transition cursor-pointer flex flex-col justify-between gap-2 ${
                              active
                                ? "border-emerald-400/50 bg-emerald-500/12 text-zinc-50"
                                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.05] hover:border-[var(--border-strong)]"
                            }`}
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span
                                style={{ fontSize: `${opt.samplePx}px` }}
                                className="font-serif-soft leading-none text-zinc-100"
                              >
                                Aa
                              </span>
                              {opt.tag && (
                                <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] text-zinc-300">
                                  {opt.tag}
                                </span>
                              )}
                            </div>
                            <div>
                              <div className="text-xs font-medium text-zinc-100">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-zinc-400">
                                {opt.description}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-sm text-zinc-300 leading-relaxed">
                      <span className="text-xs text-zinc-400 block mb-0.5">
                        Live preview
                      </span>
                      Readable, calm text that scales cleanly across every screen.
                    </div>
                  </section>

                  {/* Calm Workspace & Simplicity Preferences */}
                  <section
                    id="workspace-simplicity"
                    className="mirror-card rounded-3xl p-6 space-y-4 scroll-mt-8"
                  >
                    <div>
                      <h2 className="font-serif-soft text-lg text-zinc-100">
                        Workspace &amp; Simplicity
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Keep only what helps you right now - turn deeper tools on whenever you want them.
                      </p>
                    </div>

                    <div className="divide-y divide-[var(--border-subtle)]">
                      <div className="py-3 flex items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className="text-xs font-medium text-zinc-100">
                            Navigation view
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            Simple keeps 3 calm tabs (Home, Practice, Notes). Full adds Journey &amp; Connections.
                          </div>
                        </div>
                        <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5 text-xs shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              sfx.tick(500);
                              updateWorkspacePrefs({ depth: "simple" });
                            }}
                            className={`rounded-full px-3 py-1 transition cursor-pointer ${
                              workspacePrefs.depth === "simple"
                                ? "bg-zinc-100 text-zinc-950 font-medium"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            Simple
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              sfx.tick(540);
                              updateWorkspacePrefs({ depth: "full" });
                            }}
                            className={`rounded-full px-3 py-1 transition cursor-pointer ${
                              workspacePrefs.depth === "full"
                                ? "bg-zinc-100 text-zinc-950 font-medium"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            Full
                          </button>
                        </div>
                      </div>

                      <div className="py-3 flex items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className="text-xs font-medium text-zinc-100">
                            Show numerical scores &amp; Emotional Age
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            Off by default so Home focuses on growth styles instead of grades.
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={workspacePrefs.showScores}
                          onClick={() => {
                            sfx.tick(540);
                            updateWorkspacePrefs({
                              showScores: !workspacePrefs.showScores,
                            });
                          }}
                          className={`rounded-full border px-3.5 py-1 text-xs font-medium transition cursor-pointer shrink-0 ${
                            workspacePrefs.showScores
                              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                              : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {workspacePrefs.showScores ? "Shown" : "Hidden"}
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Guides, Glossary & Calm Shortcuts */}
                  <PwaInstallCard />

                  <section
                    id="navigation"
                    className="mirror-card rounded-3xl p-6 space-y-5 scroll-mt-8"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-400/12 text-emerald-300 shrink-0">
                          <Sparkles className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="font-serif-soft text-lg text-zinc-100">
                            Guides &amp; Shortcuts
                          </h2>
                          <p className="text-xs text-zinc-400">
                            Revisit the welcome tour, browse the glossary, or jump quickly with your keyboard.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href="/appendix"
                          onClick={() => sfx.tick(500)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-4 py-2 text-xs font-medium text-zinc-200 transition shrink-0"
                        >
                          <BookMarked className="h-3.5 w-3.5 text-zinc-400" />
                          Appendix &amp; Glossary
                        </Link>
                        <button
                          type="button"
                          onClick={() => openWelcomeTour()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-4 py-2 text-xs font-medium text-zinc-200 transition cursor-pointer shrink-0"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                          Replay welcome tour
                        </button>
                      </div>
                    </div>

                    <div className="hidden lg:grid grid-cols-2 gap-x-6 gap-y-2 border-t border-[var(--border-subtle)] pt-4 text-xs">
                      {[
                        { keys: `${modKey}B`, label: "Toggle Sidebar" },
                        { keys: `${modKey}K`, label: "Quick Search" },
                        { keys: `${modKey}⇧G`, label: "Take a Breath" },
                        { keys: `${modKey}⇧L`, label: "Privacy Lock" },
                      ].map((s) => (
                        <div
                          key={s.label}
                          className="flex items-center justify-between gap-2 py-1"
                        >
                          <span className="text-zinc-300">{s.label}</span>
                          <kbd className="rounded border border-[var(--border-subtle)] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                            {s.keys}
                          </kbd>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4 text-xs text-zinc-400">
                      <div className="flex flex-wrap items-center gap-4">
                        <Link
                          href="/privacy"
                          onClick={() => sfx.tick(500)}
                          className="hover:text-zinc-100 transition"
                        >
                          Privacy &amp; Data
                        </Link>
                        <Link
                          href="/terms"
                          onClick={() => sfx.tick(500)}
                          className="hover:text-zinc-100 transition"
                        >
                          Terms &amp; Safety
                        </Link>
                      </div>
                      <a
                        href="https://github.com/tehjawn/lovemyself/issues"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-zinc-100 transition"
                      >
                        Share feedback or report a bug
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </section>
                </>
              )}

              {/* 2. SPACES: LoveOurselves & Chapters */}
              {activeSection === "spaces" && <CouplesSpacesCard onStatus={flash} />}

              {/* 3. PRIVACY & SYNC: Automatic Private Sync + On-Device Lock + Offline File Backup */}
              {activeSection === "privacy" && (
                <>
                  <div id="sync" className="scroll-mt-8">
                    <CloudSyncCard onSynced={loadAll} />
                  </div>
                  <PrivacyLockCard />
                  <EncryptedSyncCard onMerged={loadAll} />
                </>
              )}

              {/* 4. DATA & STORAGE: Storage Health + Backups + Erase */}
              {activeSection === "data" && (
                <>
                  <StorageHealthCard
                    dbBytes={health?.storage?.dbBytes}
                    mediaBytes={health?.storage?.mediaBytes}
                    onSqliteOptimized={loadHealth}
                  />

                  <section
                    id="backups"
                    className="mirror-card rounded-3xl p-6 space-y-5 scroll-mt-8"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-400/12 text-violet-300 shrink-0">
                        <FolderLock className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="font-serif-soft text-lg text-zinc-100">
                          Data &amp; Backups
                        </h2>
                        <p className="text-xs text-zinc-400">
                          {webMode
                            ? "Because your journal stays strictly in this browser, export a JSON backup anytime (especially before clearing Safari or browser data)."
                            : "Export your entries anytime or back up your private local folder."}
                        </p>
                      </div>
                    </div>

                    {health && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="rounded-2xl bg-white/[0.02] border border-[var(--border-subtle)] p-3.5 space-y-1">
                          <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                            <HardDrive className="h-3.5 w-3.5" /> Private Folder
                          </div>
                          <div className="font-mono text-[11px] text-zinc-200 break-all">
                            {health.storage.dataDir}
                          </div>
                        </div>
                        <div className="rounded-2xl bg-white/[0.02] border border-[var(--border-subtle)] p-3.5 space-y-1">
                          <div className="text-[11px] text-zinc-400">Local Database</div>
                          <div className="font-mono text-sm text-zinc-100">
                            {formatBytes(health.storage.dbBytes)}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {health.storage.totalCheckIns} check-ins ·{" "}
                            {health.storage.totalBiometrics} sleep days
                          </div>
                        </div>
                        <div className="rounded-2xl bg-white/[0.02] border border-[var(--border-subtle)] p-3.5 space-y-1">
                          <div className="text-[11px] text-zinc-400">Local Media</div>
                          <div className="font-mono text-sm text-zinc-100">
                            {health.storage.mediaFiles} file(s) (
                            {formatBytes(health.storage.mediaBytes)})
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            Private to this device
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Export buttons */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      {webMode ? (
                        <>
                          <button
                            type="button"
                            onClick={() => triggerWebDownload("json")}
                            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 text-xs font-medium hover:bg-white transition cursor-pointer"
                          >
                            <FileJson className="h-3.5 w-3.5" />
                            Export JSON Backup
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerWebDownload("markdown")}
                            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] px-5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.07] transition cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Export Markdown
                          </button>
                          <label className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] px-5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.07] transition cursor-pointer">
                            <Upload className="h-3.5 w-3.5" />
                            Import JSON Backup
                            <input
                              type="file"
                              accept=".json,application/json"
                              disabled={busy}
                              onChange={handleImportJsonBackup}
                              className="hidden"
                            />
                          </label>
                        </>
                      ) : (
                        <>
                          <a
                            href="/api/sovereignty/export?format=json"
                            onClick={() => {
                              recordSessionBackup();
                              sfx.tick(600);
                            }}
                            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 text-xs font-medium hover:bg-white transition"
                          >
                            <FileJson className="h-3.5 w-3.5" />
                            Export JSON Backup
                          </a>
                          <a
                            href="/api/sovereignty/export?format=markdown"
                            onClick={() => {
                              recordSessionBackup();
                              sfx.tick(600);
                            }}
                            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] px-5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.07] transition"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Export Markdown
                          </a>
                          <label className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] px-5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.07] transition cursor-pointer">
                            <Upload className="h-3.5 w-3.5" />
                            Import JSON Backup
                            <input
                              type="file"
                              accept=".json,application/json"
                              disabled={busy}
                              onChange={handleImportJsonBackup}
                              className="hidden"
                            />
                          </label>

                          {health && health.storage.demoCount > 0 ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runManage("clear_demo")}
                              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-200 hover:bg-amber-500/15 transition cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Clear Demo Data ({health.storage.demoCount})
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runManage("seed_demo")}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-2.5 text-xs text-zinc-300 hover:bg-white/[0.06] transition cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Try Demo Data
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {/* Progressive Disclosure: Reset / Erase Data */}
                    <div className="border-t border-[var(--border-subtle)] pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          setShowDangerZone((v) => !v);
                          sfx.tick(460);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-rose-300 transition cursor-pointer"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {showDangerZone ? "Hide erase options" : "Erase all stored data..."}
                        {showDangerZone ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {showDangerZone && (
                        <div className="mt-3 rounded-2xl border border-rose-500/25 bg-rose-500/[0.05] p-4 sm:p-5 space-y-4">
                          <p className="text-xs text-zinc-300 leading-relaxed">
                            Permanently clears all local check-ins, audio/video recordings, wins,
                            patterns, and reviews from this device. Once started, you&apos;ll still
                            have a 5-second burning pause to stop and undo.
                          </p>

                          {/* Step 1: Required Session Backup */}
                          <div
                            className={`rounded-xl border px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 ${
                              sessionBackupAt
                                ? "border-emerald-400/25 bg-emerald-500/[0.07]"
                                : "border-amber-400/30 bg-amber-500/[0.08]"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CheckCircle2
                                className={`h-4 w-4 shrink-0 ${
                                  sessionBackupAt
                                    ? "text-emerald-300"
                                    : "text-amber-300/75"
                                }`}
                              />
                              <div className="text-xs min-w-0">
                                {sessionBackupAt ? (
                                  <span className="text-emerald-200">
                                    Step 1 complete · Backup downloaded this session (
                                    {new Date(sessionBackupAt).toLocaleTimeString([], {
                                      hour: "numeric",
                                      minute: "2-digit",
                                    })}
                                    )
                                  </span>
                                ) : (
                                  <span className="text-amber-100">
                                    Step 1 required · Download a private backup first so you never lose your notes by accident.
                                  </span>
                                )}
                              </div>
                            </div>
                            {!sessionBackupAt && (
                              <button
                                type="button"
                                onClick={triggerSessionBackup}
                                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-1.5 text-xs font-medium transition cursor-pointer shrink-0"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download JSON Backup
                              </button>
                            )}
                          </div>

                          {/* Step 2: Confirm phrase + 5s Burn Ritual */}
                          <div
                            className={`flex flex-wrap items-center gap-2.5 transition-opacity ${
                              sessionBackupAt ? "opacity-100" : "opacity-45"
                            }`}
                          >
                            <input
                              type="text"
                              value={wipePhrase}
                              disabled={!sessionBackupAt}
                              onChange={(e) => setWipePhrase(e.target.value)}
                              placeholder={
                                sessionBackupAt
                                  ? 'Step 2: Type "WIPE MIRROR"'
                                  : "Download a backup above to unlock"
                              }
                              className="mirror-input rounded-full px-4 py-2 text-xs font-mono text-rose-100 placeholder:text-zinc-500 w-64 disabled:cursor-not-allowed"
                            />
                            <button
                              type="button"
                              disabled={
                                !sessionBackupAt ||
                                wipePhrase !== "WIPE MIRROR" ||
                                busy
                              }
                              onClick={() => {
                                sfx.tick(420);
                                setBurnModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 text-white px-5 py-2 text-xs font-medium hover:from-amber-400 hover:to-rose-400 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <Flame className="h-3.5 w-3.5" />
                              Burn &amp; Erase All Data
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </section>
                </>
              )}

              {/* 5. DEVICES & AI: Oura Ring, Local AI Engines, Mac App Updates */}
              {activeSection === "integrations" && (
                <>
                  {/* Optional Oura Ring Integration */}
                  <section
                    id="oura"
                    className="mirror-card rounded-3xl p-6 space-y-5 scroll-mt-8"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-0.5">
                        <h2 className="font-serif-soft text-lg text-zinc-100">
                          Oura Ring Integration
                        </h2>
                        <p className="text-xs text-zinc-400">
                          Optional - import local Oura CSV/JSON sleep &amp; HRV exports to see sleep
                          correlations in Journey.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={ouraEnabled}
                        onClick={toggleOura}
                        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition cursor-pointer ${
                          ouraEnabled
                            ? "border-emerald-400/50 bg-emerald-500/30"
                            : "border-[var(--border-strong)] bg-white/[0.04]"
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 rounded-full transition-transform ${
                            ouraEnabled
                              ? "translate-x-6 bg-emerald-300"
                              : "translate-x-1 bg-zinc-400"
                          }`}
                        />
                      </button>
                    </div>

                    {ouraEnabled && (
                      <div className="space-y-5 border-t border-[var(--border-subtle)] pt-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-zinc-400">
                            Sleep &amp; Recovery Import (Oura CSV / JSON)
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setOuraFormat("csv");
                              setOuraText(sampleCsv);
                              sfx.tick(560);
                            }}
                            className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.08] transition cursor-pointer"
                          >
                            Load Sample Oura CSV
                          </button>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                          <div className="lg:col-span-7 space-y-3">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/[0.02] hover:bg-white/[0.05] px-4 py-2 text-xs text-zinc-200 cursor-pointer transition">
                                <Upload className="h-3.5 w-3.5 text-emerald-400" />
                                Choose Oura CSV / JSON File
                                <input
                                  type="file"
                                  accept=".csv,.json,text/csv,application/json"
                                  onChange={handleOuraFile}
                                  className="hidden"
                                />
                              </label>

                              <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-0.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => setOuraFormat("csv")}
                                  className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                                    ouraFormat === "csv"
                                      ? "bg-zinc-100 text-zinc-950 font-medium"
                                      : "text-zinc-500"
                                  }`}
                                >
                                  CSV
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setOuraFormat("json")}
                                  className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                                    ouraFormat === "json"
                                      ? "bg-zinc-100 text-zinc-950 font-medium"
                                      : "text-zinc-500"
                                  }`}
                                >
                                  JSON
                                </button>
                              </div>
                            </div>

                            <textarea
                              rows={5}
                              value={ouraText}
                              onChange={(e) => setOuraText(e.target.value)}
                              onKeyDown={(e) =>
                                handleActionModEnter(
                                  e,
                                  () => void importOura(),
                                  Boolean(ouraText.trim()) && !busy
                                )
                              }
                              placeholder="Paste Oura CSV or JSON export here, or select a file above..."
                              className="mirror-input w-full rounded-2xl p-3 font-mono text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
                            />

                            <button
                              type="button"
                              disabled={!ouraText.trim() || busy}
                              onClick={importOura}
                              className="rounded-full bg-zinc-100 text-zinc-950 px-5 py-2 text-xs font-medium hover:bg-white transition cursor-pointer disabled:opacity-40"
                            >
                              Import Sleep Data
                            </button>
                          </div>

                          {/* Quick Manual Daily Biometric Input */}
                          <div className="lg:col-span-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 space-y-3">
                            <div className="text-xs font-semibold text-zinc-200">
                              Quick Manual Day Entry
                            </div>
                            <div className="grid grid-cols-2 gap-2.5 text-xs">
                              <label className="space-y-1">
                                <span className="text-[11px] text-zinc-500">Date</span>
                                <input
                                  type="date"
                                  value={manualDate}
                                  onChange={(e) => setManualDate(e.target.value)}
                                  className="w-full rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-zinc-100"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-[11px] text-zinc-500">
                                  Sleep Score
                                </span>
                                <input
                                  type="number"
                                  value={manualSleep}
                                  onChange={(e) => setManualSleep(e.target.value)}
                                  className="w-full rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-zinc-100"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-[11px] text-zinc-500">Readiness</span>
                                <input
                                  type="number"
                                  value={manualReadiness}
                                  onChange={(e) => setManualReadiness(e.target.value)}
                                  className="w-full rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-zinc-100"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-[11px] text-zinc-500">HRV (ms)</span>
                                <input
                                  type="number"
                                  value={manualHrv}
                                  onChange={(e) => setManualHrv(e.target.value)}
                                  className="w-full rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-zinc-100"
                                />
                              </label>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={saveManualBio}
                              className="w-full rounded-full border border-[var(--border-strong)] bg-white/[0.05] py-2 text-xs font-medium text-zinc-100 hover:bg-white/[0.1] transition cursor-pointer"
                            >
                              Save Sleep Day
                            </button>

                            <div className="pt-2 border-t border-white/[0.06] text-[11px] text-zinc-500">
                              Latest stored: {biometrics.length} day(s)
                              {biometrics[0] && (
                                <span className="block font-mono text-zinc-400 mt-0.5">
                                  {biometrics[0].date} · Sleep{" "}
                                  {biometrics[0].sleepScore ?? "-"} · HRV{" "}
                                  {biometrics[0].hrvMs ?? "-"}ms
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Local AI Engines (Mac) or Advanced Self-Hosted Guide (Web) */}
                  {webMode ? (
                    <section
                      id="engines"
                      className="mirror-card rounded-3xl p-6 space-y-4 scroll-mt-8"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-2.5">
                          <Cpu className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <h2 className="text-base font-semibold text-zinc-100">
                              Optional Desktop AI Companion
                            </h2>
                            <p className="text-xs text-zinc-400 max-w-xl leading-relaxed">
                              Everything in this browser app works privately offline right now,
                              including Built-in Talk, 18 Text Threads, Check-ins, and Practice Deck.
                              You can also connect your own desktop AI or BYOK provider inside Talk.
                            </p>
                          </div>
                        </div>
                        <Link
                          href="/talk"
                          className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-4 py-2 text-xs font-medium hover:bg-white transition shrink-0"
                        >
                          Open Talk settings
                        </Link>
                      </div>

                      <details className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4">
                        <summary className="text-xs font-medium text-zinc-300 cursor-pointer select-none">
                          Advanced · Self-hosted Apple Silicon desktop setup
                        </summary>
                        <div className="mt-4 space-y-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href="https://github.com/tehjawn/lovemyself/releases/latest/download/LoveMyself-macOS.dmg"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-4 py-1.5 text-xs font-medium hover:bg-white transition"
                            >
                              <Download className="h-3.5 w-3.5" /> Mac App (.dmg)
                            </a>
                            <a
                              href="https://github.com/tehjawn/lovemyself"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.06] transition"
                            >
                              GitHub <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 space-y-1">
                              <div className="font-medium text-zinc-200">
                                Local AI Reflections
                              </div>
                              <div className="text-zinc-400">
                                Runs private local models on your own desktop without cloud servers.
                              </div>
                            </div>
                            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 space-y-1">
                              <div className="font-medium text-zinc-200">
                                Local Voice &amp; Transcription
                              </div>
                              <div className="text-zinc-400">
                                Optional offline speech-to-text and natural voice narration on Mac.
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-[11px] text-zinc-500">
                              Developer terminal install:
                            </div>
                            <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3 font-mono text-xs text-emerald-300 overflow-x-auto">
                              git clone https://github.com/tehjawn/lovemyself.git &amp;&amp; cd
                              lovemyself &amp;&amp; ./setup-mac.sh
                            </div>
                          </div>
                        </div>
                      </details>
                    </section>
                  ) : (
                    <section
                      id="engines"
                      className="mirror-card rounded-3xl p-6 space-y-5 scroll-mt-8"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 shrink-0">
                            <Cpu className="h-5 w-5" />
                          </div>
                          <div>
                            <h2 className="font-serif-soft text-lg text-zinc-100">
                              Local AI Engines
                            </h2>
                            <p className="text-xs text-zinc-400">
                              Runs 100% offline on your Mac - locked to localhost.
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              sfx.tick(540);
                              void loadHealth();
                              void loadEngineSettings();
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.06] cursor-pointer transition"
                          >
                            <RefreshCw className="h-3.5 w-3.5" /> Re-check
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowAdvancedEngines((v) => !v);
                              sfx.tick(500);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.06] cursor-pointer transition"
                          >
                            {showAdvancedEngines ? (
                              <>
                                Hide paths <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                Configure <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Calm Compact Status Summary */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-100">Ollama AI</div>
                            <div className="text-xs text-zinc-400 truncate">
                              {settings?.ollamaModel ||
                                health?.ollama.configuredModel ||
                                "Local model"}
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium shrink-0 ${
                              health?.ollama.reachable && health.ollama.modelInstalled
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-amber-500/15 text-amber-200"
                            }`}
                          >
                            {health?.ollama.reachable
                              ? health.ollama.modelInstalled
                                ? "Ready"
                                : "Pull model"
                              : "Offline"}
                          </span>
                        </div>

                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-100">
                              Whisper Speech-to-Text
                            </div>
                            <div className="text-xs text-zinc-400">
                              Apple Silicon Metal · ffmpeg{" "}
                              {health?.whisper.ffmpegAvailable ? "ready" : "missing"}
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium shrink-0 ${
                              health?.whisper.ready
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-white/[0.06] text-zinc-400"
                            }`}
                          >
                            {health?.whisper.ready ? "Ready" : "Not set up"}
                          </span>
                        </div>
                      </div>

                      {/* Progressive Disclosure: Advanced Paths & Local URLs */}
                      {showAdvancedEngines && (
                        <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3">
                              <div className="text-xs font-medium text-zinc-100">
                                Ollama Configuration
                              </div>
                              {settings && (
                                <div className="space-y-2.5 text-xs">
                                  <label className="block space-y-1">
                                    <span className="text-[11px] text-zinc-400">
                                      Local Base URL
                                    </span>
                                    <input
                                      type="text"
                                      value={settings.ollamaBaseUrl}
                                      onChange={(e) =>
                                        setSettings({
                                          ...settings,
                                          ollamaBaseUrl: e.target.value,
                                        })
                                      }
                                      className="mirror-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-200"
                                    />
                                  </label>
                                  <label className="block space-y-1">
                                    <span className="text-[11px] text-zinc-400">
                                      Local Model (e.g. qwen2.5:14b, llama3.1:8b)
                                    </span>
                                    <input
                                      type="text"
                                      value={settings.ollamaModel}
                                      onChange={(e) =>
                                        setSettings({
                                          ...settings,
                                          ollamaModel: e.target.value,
                                        })
                                      }
                                      className="mirror-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-200"
                                    />
                                  </label>
                                </div>
                              )}
                            </div>

                            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3">
                              <div className="text-xs font-medium text-zinc-100">
                                whisper.cpp Paths
                              </div>
                              {settings && (
                                <div className="space-y-2.5 text-xs">
                                  <label className="block space-y-1">
                                    <span className="text-[11px] text-zinc-400">
                                      Binary Path
                                    </span>
                                    <input
                                      type="text"
                                      value={settings.whisperBinPath}
                                      onChange={(e) =>
                                        setSettings({
                                          ...settings,
                                          whisperBinPath: e.target.value,
                                        })
                                      }
                                      className="mirror-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-200"
                                    />
                                  </label>
                                  <label className="block space-y-1">
                                    <span className="text-[11px] text-zinc-400">
                                      Local Speech Model Path
                                    </span>
                                    <input
                                      type="text"
                                      value={settings.whisperModelPath}
                                      title={settings.whisperModelPath}
                                      onChange={(e) =>
                                        setSettings({
                                          ...settings,
                                          whisperModelPath: e.target.value,
                                        })
                                      }
                                      className="mirror-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-200"
                                    />
                                  </label>
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={saveSettings}
                            className="rounded-full bg-zinc-100 text-zinc-950 px-5 py-2 text-xs font-medium hover:bg-white transition cursor-pointer"
                          >
                            Save local config
                          </button>
                        </div>
                      )}
                    </section>
                  )}

                  {/* Local Mac App Updates (returns null on web) */}
                  <AppUpdateCard />
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Moderately Slow 5.5-Second Burning Erase Ritual (with instant Undo) */}
      <EmberBurnEraseModal
        open={burnModalOpen}
        onCancel={() => {
          setBurnModalOpen(false);
          setWipePhrase("");
          flash("Stopped - all your local data is completely intact.");
        }}
        onCommitErase={() => runManage("secure_wipe")}
        onCompleteClose={() => {
          setBurnModalOpen(false);
          setShowDangerZone(false);
        }}
      />
    </div>
  );
}
