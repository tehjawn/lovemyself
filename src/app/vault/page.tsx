"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  FileJson,
  FileText,
  FolderLock,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Type,
  Upload,
  UserRound,
} from "lucide-react";
import type { BiometricRecord, LocalSettings } from "@/types/mirror";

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
const StorageHealthCard = dynamic(
  () => import("@/components/StorageHealthCard").then((m) => m.StorageHealthCard),
  {
    ssr: false,
    loading: () => <div className="h-44 rounded-3xl mirror-shimmer" />,
  }
);
import {
  getPersonalNames,
  subscribePersonalNames,
} from "@/lib/appSpace";
import { syncPersonalNamesEverywhere } from "@/lib/couplesStore";
import { getLocalDateKey } from "@/lib/dateUtils";
import { handleActionModEnter } from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import {
  DEFAULT_FONT_SCALE,
  FONT_SCALE_OPTIONS,
  getFontScale,
  setFontScale,
  type FontScaleId,
} from "@/lib/fontScale";
import { getOuraEnabled, setOuraEnabled } from "@/lib/ouraPreference";
import {
  getOnboardingState,
  openWelcomeTour,
  subscribeOnboarding,
  updateOnboardingState,
  type SidebarMode,
} from "@/lib/onboarding";
import {
  isWebMode,
  webBuildExport,
  webImportBiometrics,
  webListBiometrics,
  webWipeAllData,
} from "@/lib/webStore";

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

export default function VaultPage() {
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [settings, setSettings] = useState<LocalSettings | null>(null);
  const [biometrics, setBiometrics] = useState<BiometricRecord[]>([]);
  const [sampleCsv, setSampleCsv] = useState("");

  const [myName, setMyName] = useState("");
  const [partnerName, setPartnerName] = useState("");
  const [fontScale, setFontScaleState] = useState<FontScaleId>(DEFAULT_FONT_SCALE);
  const [sidebarMode, setSidebarModeState] = useState<SidebarMode>("full");
  const [ouraEnabled, setOuraEnabledState] = useState(false);
  const [ouraText, setOuraText] = useState("");
  const [ouraFormat, setOuraFormat] = useState<"csv" | "json">("csv");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual biometric quick-entry
  const [manualDate, setManualDate] = useState(() => getLocalDateKey());
  const [manualSleep, setManualSleep] = useState("80");
  const [manualHrv, setManualHrv] = useState("52");
  const [manualReadiness, setManualReadiness] = useState("79");

  // Secure wipe & progressive disclosure for technical/destructive controls
  const [wipePhrase, setWipePhrase] = useState("");
  const [showAdvancedEngines, setShowAdvancedEngines] = useState(false);
  const [showDangerZone, setShowDangerZone] = useState(false);
  const [busy, setBusy] = useState(false);

  const webMode = isWebMode();

  const loadAll = async () => {
    if (webMode) {
      const bd = webListBiometrics();
      setBiometrics(bd.biometrics);
      setSampleCsv(bd.sampleCsv);
      return;
    }
    const [hRes, sRes, bRes] = await Promise.all([
      fetch("/api/health"),
      fetch("/api/settings"),
      fetch("/api/biometrics"),
    ]);
    if (hRes.ok) setHealth(await hRes.json());
    if (sRes.ok) setSettings((await sRes.json()).settings);
    if (bRes.ok) {
      const bd = await bRes.json();
      setBiometrics(bd.biometrics || []);
      setSampleCsv(bd.sampleCsv || "");
    }
  };

  useEffect(() => {
    const initialNames = getPersonalNames();
    setMyName(initialNames.myName);
    setPartnerName(initialNames.partnerName);
    const unsubNames = subscribePersonalNames((n) => {
      setMyName(n.myName);
      setPartnerName(n.partnerName);
    });
    setFontScaleState(getFontScale());
    setSidebarModeState(getOnboardingState().sidebarMode);
    const unsubOnboarding = subscribeOnboarding((st) =>
      setSidebarModeState(st.sidebarMode)
    );
    setOuraEnabledState(getOuraEnabled());
    loadAll();
    return () => {
      unsubNames();
      unsubOnboarding();
    };
  }, []);

  const handleSaveNames = async (e: React.FormEvent) => {
    e.preventDefault();
    await syncPersonalNamesEverywhere({ myName, partnerName });
    flash("Saved your preferred names privately on this device.");
  };

  const handleFontScaleChange = (next: FontScaleId) => {
    setFontScaleState(next);
    setFontScale(next);
    sfx.tick(560);
  };

  const handleSidebarModeChange = (next: SidebarMode) => {
    setSidebarModeState(next);
    updateOnboardingState({ sidebarMode: next, sidebarModeManual: true });
    sfx.tick(next === "quiet" ? 500 : 580);
  };

  const toggleOura = () => {
    const next = !ouraEnabled;
    setOuraEnabledState(next);
    setOuraEnabled(next);
    sfx.tick(next ? 600 : 460);
  };

  const flash = (msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
    sfx.chime();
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
        flash(`Imported ${data.importedCount} sleep/recovery day(s) privately on this device.`);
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
      flash(`Imported ${data.importedCount} Oura biometric day(s) into local SQLite.`);
      loadAll();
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
      loadAll();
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
      loadAll();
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
    sfx.tick(600);
  };

  const runManage = async (
    action: "clear_demo" | "seed_demo" | "secure_wipe"
  ) => {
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
        loadAll();
        return;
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
      loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
          Settings
        </h1>
        <p className="text-sm text-zinc-400">
          Everything stays privately on your own device - zero cloud sync, zero external tracking.
        </p>
      </header>

      {statusMsg && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Section -1: Preferred First Names (LoveMyself & LoveOurselves) */}
      <section id="names" className="mirror-card rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 shrink-0">
            <UserRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif-soft text-lg text-zinc-100">
              Your Names
            </h2>
            <p className="text-xs text-zinc-400">
              Optional - personalizes greetings in LoveMyself and partner labels in LoveOurselves.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveNames} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1.5 block">
              <span className="text-xs text-zinc-400">Your first name (LoveMyself)</span>
              <input
                type="text"
                value={myName}
                onChange={(e) => setMyName(e.target.value)}
                placeholder="e.g., Sam"
                maxLength={32}
                className="mirror-input w-full rounded-2xl px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs text-zinc-400">Partner&apos;s first name (LoveOurselves)</span>
              <input
                type="text"
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                placeholder="e.g., Alex"
                maxLength={32}
                className="mirror-input w-full rounded-2xl px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-zinc-500">
              Tip: Click the LoveMyself logo at top-left anytime to switch to LoveOurselves.
            </span>
            <button
              type="submit"
              className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer shrink-0"
            >
              Save names
            </button>
          </div>
        </form>
      </section>

      {/* Section 0: App-Wide Text Size / Reading Comfort */}
      <section className="mirror-card rounded-3xl p-6 space-y-5">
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
                  <div className="text-xs font-medium text-zinc-100">{opt.label}</div>
                  <div className="text-[11px] text-zinc-400">{opt.description}</div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-sm text-zinc-300 leading-relaxed">
          <span className="text-xs text-zinc-400 block mb-0.5">Live preview</span>
          Take a quiet breath - notice how comfortable this feels on your eyes right now.
        </div>
      </section>

      {/* Section 0.75: Welcome Tour & Quiet Sidebar */}
      <section className="mirror-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-400/12 text-emerald-300 shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif-soft text-lg text-zinc-100">
                Welcome Tour &amp; Navigation
              </h2>
              <p className="text-xs text-zinc-400">
                Keep the sidebar calm with 3 essentials or show every tool openly.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openWelcomeTour()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-4 py-2 text-xs font-medium text-zinc-200 transition cursor-pointer shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
            Replay welcome tour
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {[
            {
              id: "quiet" as SidebarMode,
              label: "Quiet Start",
              desc: "Show Summary, Today & Self-Check up front; tuck extra tools under More tools.",
            },
            {
              id: "full" as SidebarMode,
              label: "Full Sidebar",
              desc: "Show every section and reflection tool openly in the sidebar.",
            },
          ].map((opt) => {
            const active = sidebarMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSidebarModeChange(opt.id)}
                className={`rounded-2xl border px-4 py-3 text-left transition cursor-pointer space-y-1 ${
                  active
                    ? "border-emerald-400/50 bg-emerald-500/12 text-zinc-50"
                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.05] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="text-xs font-medium text-zinc-100">{opt.label}</div>
                <div className="text-[11px] text-zinc-400 leading-relaxed">
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 1: Optional Oura Ring Integration Toggle & Importer */}
      <section className="mirror-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="font-serif-soft text-lg text-zinc-100">
              Oura Ring Integration
            </h2>
            <p className="text-xs text-zinc-400">
              Optional - import local Oura CSV/JSON sleep &amp; HRV exports to see sleep correlations
              in Journey.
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
                        ouraFormat === "csv" ? "bg-zinc-100 text-zinc-950 font-medium" : "text-zinc-500"
                      }`}
                    >
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setOuraFormat("json")}
                      className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                        ouraFormat === "json" ? "bg-zinc-100 text-zinc-950 font-medium" : "text-zinc-500"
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
                    <span className="text-[11px] text-zinc-500">Sleep Score</span>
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
                      {biometrics[0].date} · Sleep {biometrics[0].sleepScore ?? "-"} · HRV{" "}
                      {biometrics[0].hrvMs ?? "-"}ms
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Local AI Engines (Mac) or Run Offline on Mac Guide (Web) */}
      {webMode ? (
        <section className="mirror-card rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <Cpu className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-zinc-100">
                  Unlock Full Offline AI on Your Own Machine
                </h2>
                <p className="text-xs text-zinc-500 max-w-xl">
                  This web version stores everything privately in your browser. Host the open-source
                  project locally on an Apple Silicon Mac to unlock these offline-only features:
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href="https://github.com/tehjawn/lovemyself/releases/latest/download/LoveMyself-macOS.dmg"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-4 py-2 text-xs font-medium hover:bg-white transition"
              >
                <Download className="h-3.5 w-3.5" /> Mac App (.dmg)
              </a>
              <a
                href="https://github.com/tehjawn/lovemyself"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2 text-xs text-zinc-200 hover:bg-white/[0.06] transition"
              >
                GitHub <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 space-y-1">
              <div className="font-medium text-zinc-200">Neural Voice Guide (Kokoro-82M)</div>
              <div className="text-zinc-500">
                Natural soft feminine voices (Nicole, Bella, Sky, Emma) reading quiz questions and
                practice scenarios aloud.
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 space-y-1">
              <div className="font-medium text-zinc-200">Offline Transcription (whisper.cpp)</div>
              <div className="text-zinc-500">
                Fast Metal-accelerated local speech-to-text for audio &amp; video reflections.
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 space-y-1">
              <div className="font-medium text-zinc-200">Local AI Reflections (Ollama)</div>
              <div className="text-zinc-500">
                Deep private journaling insights and weekly pattern reviews powered by Qwen 2.5.
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 space-y-1">
              <div className="font-medium text-zinc-200">Custom AI Practice Scenarios</div>
              <div className="text-zinc-500">
                Generate unlimited 3-turn practice conversations tailored to your current focus
                area.
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] text-zinc-500">One-command Apple Silicon Mac setup:</div>
            <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5 font-mono text-xs text-emerald-300 overflow-x-auto">
              git clone https://github.com/tehjawn/lovemyself.git &amp;&amp; cd lovemyself &amp;&amp; ./setup-mac.sh
            </div>
          </div>
        </section>
      ) : (
        <section className="mirror-card rounded-3xl p-6 space-y-5">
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
                  loadAll();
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
                  {settings?.ollamaModel || health?.ollama.configuredModel || "Local model"}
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
                <div className="text-xs font-medium text-zinc-100">Whisper Speech-to-Text</div>
                <div className="text-xs text-zinc-400">
                  Apple Silicon Metal · ffmpeg {health?.whisper.ffmpegAvailable ? "ready" : "missing"}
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
                  <div className="text-xs font-medium text-zinc-100">Ollama Configuration</div>
                  {settings && (
                    <div className="space-y-2.5 text-xs">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-zinc-400">Local Base URL</span>
                        <input
                          type="text"
                          value={settings.ollamaBaseUrl}
                          onChange={(e) =>
                            setSettings({ ...settings, ollamaBaseUrl: e.target.value })
                          }
                          className="mirror-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-200"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-zinc-400">
                          Quantized Model (e.g. qwen2.5:14b, llama3.1:8b)
                        </span>
                        <input
                          type="text"
                          value={settings.ollamaModel}
                          onChange={(e) =>
                            setSettings({ ...settings, ollamaModel: e.target.value })
                          }
                          className="mirror-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-200"
                        />
                      </label>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3">
                  <div className="text-xs font-medium text-zinc-100">whisper.cpp Paths</div>
                  {settings && (
                    <div className="space-y-2.5 text-xs">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-zinc-400">Binary Path</span>
                        <input
                          type="text"
                          value={settings.whisperBinPath}
                          onChange={(e) =>
                            setSettings({ ...settings, whisperBinPath: e.target.value })
                          }
                          className="mirror-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-200"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-zinc-400">Local GGML Model Path</span>
                        <input
                          type="text"
                          value={settings.whisperModelPath}
                          title={settings.whisperModelPath}
                          onChange={(e) =>
                            setSettings({ ...settings, whisperModelPath: e.target.value })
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

      {/* Section 2.4: Local Mac App Updates (GitHub pull + safe rebuild + restart) */}
      <AppUpdateCard />

      {/* Section 2.5: Phone & Mac Encrypted Sync (.lovemyself) */}
      <EncryptedSyncCard onMerged={loadAll} />

      {/* Section 2.6: Optional On-Device Privacy Lock (4/6-digit code, Touch ID, 24h recovery) */}
      <PrivacyLockCard />

      {/* Section 2.7: Storage & Data Health (5 MB browser meter, Deep Archive, Crunch, SQLite VACUUM) */}
      <StorageHealthCard
        dbBytes={health?.storage?.dbBytes}
        mediaBytes={health?.storage?.mediaBytes}
        onSqliteOptimized={loadAll}
      />

      {/* Section 3: Data & Backups */}
      <section className="mirror-card rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-400/12 text-violet-300 shrink-0">
            <FolderLock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif-soft text-lg text-zinc-100">
              Data &amp; Backups
            </h2>
            <p className="text-xs text-zinc-400">
              Export your entries anytime or back up your private local folder.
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
                {health.storage.totalCheckIns} check-ins · {health.storage.totalBiometrics} sleep days
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.02] border border-[var(--border-subtle)] p-3.5 space-y-1">
              <div className="text-[11px] text-zinc-400">Local Media</div>
              <div className="font-mono text-sm text-zinc-100">
                {health.storage.mediaFiles} file(s) ({formatBytes(health.storage.mediaBytes)})
              </div>
              <div className="text-[11px] text-zinc-400">
                Owner-only 0600 permissions
              </div>
            </div>
          </div>
        )}

        {/* Export buttons (unified rounded-full style) */}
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
            </>
          ) : (
            <>
              <a
                href="/api/sovereignty/export?format=json"
                onClick={() => sfx.tick(600)}
                className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 text-xs font-medium hover:bg-white transition"
              >
                <FileJson className="h-3.5 w-3.5" />
                Export JSON Backup
              </a>
              <a
                href="/api/sovereignty/export?format=markdown"
                onClick={() => sfx.tick(600)}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] px-5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.07] transition"
              >
                <FileText className="h-3.5 w-3.5" />
                Export Markdown
              </a>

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
            <div className="mt-3 rounded-2xl border border-rose-500/25 bg-rose-500/[0.05] p-4 space-y-3">
              <p className="text-xs text-zinc-300 leading-relaxed">
                Permanently deletes all local check-ins, audio/video recordings, wins, patterns,
                and reviews from this device. This cannot be undone.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={wipePhrase}
                  onChange={(e) => setWipePhrase(e.target.value)}
                  placeholder='Type "WIPE MIRROR" to confirm'
                  className="mirror-input rounded-full px-4 py-2 text-xs font-mono text-rose-100 placeholder:text-zinc-500 w-60"
                />
                <button
                  type="button"
                  disabled={wipePhrase !== "WIPE MIRROR" || busy}
                  onClick={() => runManage("secure_wipe")}
                  className="rounded-full bg-rose-500 text-white px-5 py-2 text-xs font-medium hover:bg-rose-400 transition cursor-pointer disabled:opacity-35"
                >
                  Erase All Data
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
