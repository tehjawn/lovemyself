"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  ClipboardCheck,
  Download,
  Dumbbell,
  Feather,
  Flower2,
  LayoutGrid,
  MessageCircleHeart,
  Moon,
  PlusCircle,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { AudioSanctuaryControl } from "@/components/AudioSanctuaryPopover";
import { RemindersControl } from "@/components/RemindersPopover";
import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/webStore";

const NAV_ITEMS = [
  { href: "/", label: "Summary", mobileLabel: "Summary", icon: LayoutGrid },
  { href: "/check-in", label: "Today", mobileLabel: "Today", icon: PlusCircle },
  { href: "/wins", label: "Small Wins", mobileLabel: "Wins", icon: Flower2 },
  { href: "/soft-spots", label: "Soft Spots", mobileLabel: "Soft", icon: Feather },
  { href: "/assessment", label: "Weekly Check-in", mobileLabel: "Check-in", icon: ClipboardCheck },
  { href: "/practice", label: "Practice", mobileLabel: "Practice", icon: Dumbbell },
  { href: "/talk", label: "Talk", mobileLabel: "Talk", icon: MessageCircleHeart },
  { href: "/insights", label: "Journey", mobileLabel: "Journey", icon: BarChart3 },
];

interface HealthSummary {
  sqliteReady: boolean;
  ollama: { reachable: boolean; configuredModel: string; modelInstalled: boolean };
  whisper: { ready: boolean };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [health, setHealth] = useState<HealthSummary | null>(null);

  const webMode = isWebMode();

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "light" || current === "dark") {
      setTheme(current);
    }

    if (webMode) return;

    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setHealth(d);
      })
      .catch(() => {});
  }, [webMode]);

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

  const allLocalReady = Boolean(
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

  return (
    <div className="relative min-h-screen bg-[var(--bg-obsidian)] text-[var(--text-primary)] overflow-x-clip transition-colors duration-200">
      {/* Subtle warm atmospheric wash */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className={`absolute -top-48 left-1/4 h-[520px] w-[720px] rounded-full blur-[160px] transition-opacity duration-300 ${
            theme === "dark"
              ? "bg-[#dfc9ae]/[0.045] opacity-100"
              : "bg-[#dfc9ae]/[0.22] opacity-100"
          }`}
        />
        <div
          className={`absolute bottom-0 right-1/4 h-[420px] w-[580px] rounded-full blur-[150px] transition-opacity duration-300 ${
            theme === "dark"
              ? "bg-[#a8b19d]/[0.035] opacity-100"
              : "bg-[#a8b19d]/[0.16] opacity-100"
          }`}
        />
      </div>

      <div className="relative z-10 flex min-h-screen w-full">
        {/* Quiet Warm Stone Sidebar - flush to left edge like a native Mac app */}
        <aside className="hidden md:flex md:w-60 md:flex-col md:justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-5 py-8 sticky top-0 h-screen shrink-0 z-40 transition-colors duration-200">
          <div className="space-y-9">
            <Link
              href="/"
              onClick={() => sfx.tick(480)}
              className="flex items-center gap-3 px-2.5 group"
            >
              <div className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.04]">
                <div className="h-3 w-3 rounded-full bg-[var(--text-primary)] opacity-85 group-hover:scale-110 transition-transform duration-300" />
              </div>
              <span className="text-base font-medium tracking-tight text-zinc-100">
                LoveMyself
              </span>
            </Link>

            <nav className="space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : item.href === "/insights"
                      ? isTrendsActive
                      : item.href === "/check-in"
                        ? isDailyActive
                        : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => sfx.tick(active ? 440 : 540)}
                    className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 ${
                      active
                        ? "bg-white/[0.07] text-zinc-50"
                        : "text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200"
                    }`}
                  >
                    <Icon
                      className={`h-[18px] w-[18px] transition-colors ${
                        active
                          ? "text-zinc-100"
                          : "text-zinc-500 group-hover:text-zinc-200"
                      }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Quiet Footer: Mac App + Open Source Link (Web) + Vault + Controls */}
          <div className="space-y-1 border-t border-[var(--border-subtle)] pt-4">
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

            <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-zinc-500">
              <span className="flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    webMode || allLocalReady ? "bg-emerald-400/90" : "bg-zinc-500"
                  }`}
                />
                {webMode
                  ? "Private · On-device"
                  : allLocalReady
                    ? "Local · Ready"
                    : "Local · Offline"}
              </span>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="rounded-lg p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                  aria-label={
                    theme === "dark"
                      ? "Switch to warm light theme"
                      : "Switch to warm dark theme"
                  }
                  title={theme === "dark" ? "Switch to Warm Linen (Light)" : "Switch to Cozy Umber (Dark)"}
                >
                  {theme === "dark" ? (
                    <Sun className="h-3.5 w-3.5" />
                  ) : (
                    <Moon className="h-3.5 w-3.5" />
                  )}
                </button>
                <RemindersControl align="left" />
                <AudioSanctuaryControl align="left" />
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Canvas */}
        <main className="relative z-10 flex-1 min-w-0 pb-24 md:pb-16">
          <header className="flex md:hidden items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] backdrop-blur-xl px-4 py-3 sticky top-0 z-30">
            <Link href="/" className="flex items-center gap-2">
              <div className="h-5 w-5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] flex items-center justify-center">
                <div className="h-2 w-2 rounded-full bg-[var(--text-primary)]" />
              </div>
              <span className="font-medium tracking-tight text-sm text-zinc-100">LoveMyself</span>
            </Link>
            <div className="flex items-center gap-1">
              <Link
                href="/vault"
                className="rounded-lg p-2 text-zinc-500 hover:text-zinc-100"
                aria-label="Settings"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-lg p-2 text-zinc-500 hover:text-zinc-100"
                aria-label="Toggle light or dark theme"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <RemindersControl align="right" />
              <AudioSanctuaryControl align="right" />
            </div>
          </header>

          <div className="mx-auto max-w-6xl px-6 py-8 md:px-12 md:py-11">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Dock */}
      <nav className="fixed bottom-0 inset-x-0 z-40 flex md:hidden items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] backdrop-blur-xl px-1 py-2.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : item.href === "/insights"
                ? isTrendsActive
                : item.href === "/check-in"
                  ? isDailyActive
                  : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => sfx.tick(520)}
              className={`flex flex-col items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium ${
                active ? "text-zinc-100" : "text-zinc-500"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
