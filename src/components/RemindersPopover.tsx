"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CalendarPlus, Check, Send } from "lucide-react";
import { TRANSITION_POPOVER } from "@/lib/motion";
import {
  checkAndFireBrowserReminders,
  DEFAULT_REMINDER_PREFS,
  downloadReminderCalendar,
  isNativeMacApp,
  loadReminderPrefs,
  requestBrowserNotificationPermission,
  saveReminderPrefs,
  sendTestReminder,
  WEEKDAY_LABELS,
  type ReminderPrefs,
} from "@/lib/reminders";
import { isWebMode } from "@/lib/runtime";
import { sfx } from "@/lib/sfx";

// Singleton interval shared across desktop + mobile mounted RemindersControl instances
let sharedReminderTimer: ReturnType<typeof setInterval> | null = null;
let latestReminderPrefs: ReminderPrefs = DEFAULT_REMINDER_PREFS;
let reminderSubscribers = 0;

function syncSharedReminderTimer(prefs: ReminderPrefs) {
  latestReminderPrefs = prefs;
  const needed = reminderSubscribers > 0 && (prefs.dailyEnabled || prefs.weeklyEnabled);
  if (needed && !sharedReminderTimer) {
    sharedReminderTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      checkAndFireBrowserReminders(latestReminderPrefs);
    }, 30000);
  } else if (!needed && sharedReminderTimer) {
    clearInterval(sharedReminderTimer);
    sharedReminderTimer = null;
  }
}

export function RemindersControl({ align = "left" }: { align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<ReminderPrefs>(DEFAULT_REMINDER_PREFS);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [permissionBlockedUnseen, setPermissionBlockedUnseen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    reminderSubscribers += 1;
    const loaded = loadReminderPrefs();
    setPrefs(loaded);
    syncSharedReminderTimer(loaded);
    return () => {
      reminderSubscribers = Math.max(0, reminderSubscribers - 1);
      if (reminderSubscribers === 0 && sharedReminderTimer) {
        clearInterval(sharedReminderTimer);
        sharedReminderTimer = null;
      }
    };
  }, []);

  useEffect(() => {
    syncSharedReminderTimer(prefs);
    const needsBrowserPermission =
      isWebMode() &&
      !isNativeMacApp() &&
      (prefs.dailyEnabled || prefs.weeklyEnabled) &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      window.Notification.permission === "denied";
    if (!needsBrowserPermission) {
      setPermissionBlockedUnseen(false);
    } else if (!open) {
      try {
        const ack = window.sessionStorage.getItem("lovemyself_reminder_perm_ack_v1");
        setPermissionBlockedUnseen(ack !== "1");
      } catch {
        setPermissionBlockedUnseen(true);
      }
    }
  }, [prefs, open]);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const panelWidth = 288;
    const margin = 12;
    const rawLeft = align === "right" ? rect.right - panelWidth : rect.left;
    const left = Math.max(margin, Math.min(window.innerWidth - panelWidth - margin, rawLeft));
    if (rect.top < 280) {
      setPos({ top: rect.bottom + 10, left });
    } else {
      setPos({ bottom: window.innerHeight - rect.top + 10, left });
    }
  }, [align]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const applyChange = async (partial: Partial<ReminderPrefs>) => {
    const next = { ...prefs, ...partial };
    setPrefs(next);

    // Ask browser notification permission gently when turning on in web mode
    if (
      isWebMode() &&
      !isNativeMacApp() &&
      ((partial.dailyEnabled && next.dailyEnabled) ||
        (partial.weeklyEnabled && next.weeklyEnabled))
    ) {
      await requestBrowserNotificationPermission();
    }

    const res = await saveReminderPrefs(next);
    if (res.message) {
      setStatusNote(res.message);
      setTimeout(() => setStatusNote(null), 2400);
    }
  };

  const anyActive = prefs.dailyEnabled || prefs.weeklyEnabled;
  const nativeSupported = isNativeMacApp() || !isWebMode();

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (permissionBlockedUnseen) {
            setPermissionBlockedUnseen(false);
            try {
              window.sessionStorage.setItem("lovemyself_reminder_perm_ack_v1", "1");
            } catch {
              // ignore
            }
          }
          sfx.tick(540);
        }}
        className={`relative flex h-8 w-8 sm:h-8 sm:w-8 items-center justify-center rounded-xl transition cursor-pointer ${
          open
            ? "bg-white/[0.08] text-zinc-100"
            : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
        }`}
        aria-label="Check-in reminders"
        title={
          permissionBlockedUnseen
            ? "Reminders need browser notification permission"
            : "Daily Pulse & Deep Reflection Reminders"
        }
      >
        <Bell className="h-4 w-4" />
        {permissionBlockedUnseen && (
          <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-amber-400" />
        )}
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={panelRef}
                initial={{
                  opacity: 0,
                  scale: 0.96,
                  y: pos.bottom !== undefined ? 6 : -6,
                }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.97,
                  y: pos.bottom !== undefined ? 4 : -4,
                }}
                transition={TRANSITION_POPOVER}
                style={{
                  position: "fixed",
                  left: pos.left,
                  top: pos.top,
                  bottom: pos.bottom,
                  transformOrigin:
                    pos.bottom !== undefined ? "bottom left" : "top right",
                }}
                className="z-[130] w-72 rounded-2xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] p-4 shadow-2xl space-y-4"
              >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-100">Gentle Reminders</span>
            <span className="text-[10px] text-zinc-500">
              {nativeSupported ? "macOS native" : "On-device"}
            </span>
          </div>

          {/* 1. Daily Pulse Reminder */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-200">Daily Pulse</span>
              <button
                type="button"
                onClick={() => {
                  sfx.tick(prefs.dailyEnabled ? 420 : 600);
                  applyChange({ dailyEnabled: !prefs.dailyEnabled });
                }}
                className={`rounded-full px-2.5 py-0.5 text-[11px] transition cursor-pointer ${
                  prefs.dailyEnabled
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/35"
                    : "bg-white/[0.05] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {prefs.dailyEnabled ? "On" : "Off"}
              </button>
            </div>

            {prefs.dailyEnabled && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>Every day at</span>
                <input
                  type="time"
                  value={prefs.dailyTime}
                  onChange={(e) => applyChange({ dailyTime: e.target.value })}
                  className="rounded-lg border border-[var(--border-strong)] bg-white/[0.03] px-2 py-1 font-mono text-[11px] text-zinc-100 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* 2. Self-Check Reminder */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-200">Deep Reflection</span>
              <button
                type="button"
                onClick={() => {
                  sfx.tick(prefs.weeklyEnabled ? 420 : 600);
                  applyChange({ weeklyEnabled: !prefs.weeklyEnabled });
                }}
                className={`rounded-full px-2.5 py-0.5 text-[11px] transition cursor-pointer ${
                  prefs.weeklyEnabled
                    ? "bg-amber-500/20 text-amber-200 border border-amber-400/35"
                    : "bg-white/[0.05] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {prefs.weeklyEnabled ? "On" : "Off"}
              </button>
            </div>

            {prefs.weeklyEnabled && (
              <div className="flex items-center justify-between gap-1.5 text-[11px]">
                <select
                  value={prefs.weeklyDay}
                  onChange={(e) => applyChange({ weeklyDay: Number(e.target.value) })}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-zinc-100 focus:outline-none"
                >
                  {WEEKDAY_LABELS.map((day, i) => (
                    <option key={day} value={i}>
                      {day}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={prefs.weeklyTime}
                  onChange={(e) => applyChange({ weeklyTime: e.target.value })}
                  className="rounded-lg border border-[var(--border-strong)] bg-white/[0.03] px-2 py-1 font-mono text-[11px] text-zinc-100 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Actions: Test & Add to Apple Calendar (.ics) */}
          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={async () => {
                  sfx.tick(560);
                  const msg = await sendTestReminder();
                  setStatusNote(msg);
                  setTimeout(() => setStatusNote(null), 3200);
                }}
                className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                <Send className="h-3 w-3" /> Test alert
              </button>

              {anyActive && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(580);
                    downloadReminderCalendar(prefs);
                    setStatusNote("Downloaded Calendar reminder (.ics)");
                    setTimeout(() => setStatusNote(null), 2600);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/[0.06] transition cursor-pointer"
                  title="Adds recurring system alerts to Apple Calendar / iPhone even when closed"
                >
                  <CalendarPlus className="h-3 w-3 text-emerald-400" />
                  Add to Calendar
                </button>
              )}
            </div>

            {statusNote ? (
              <div className="flex items-center gap-1.5 text-[10px] text-emerald-400">
                <Check className="h-3 w-3 shrink-0" />
                <span>{statusNote}</span>
              </div>
            ) : (
              !nativeSupported && (
                <p className="text-[10px] text-zinc-500 leading-relaxed">
                  Tip: Use <span className="text-zinc-300">Add to Calendar</span> or the Mac app for
                  alerts even when your browser is closed.
                </p>
              )
            )}
          </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
