"use client";

import { isWebMode } from "@/lib/webStore";

export interface ReminderPrefs {
  dailyEnabled: boolean;
  dailyTime: string; // "HH:MM" 24-hour
  weeklyEnabled: boolean;
  weeklyDay: number; // 0 = Sun ... 6 = Sat
  weeklyTime: string; // "HH:MM" 24-hour
}

export const DEFAULT_REMINDER_PREFS: ReminderPrefs = {
  dailyEnabled: false,
  dailyTime: "20:30",
  weeklyEnabled: false,
  weeklyDay: 0, // Sunday
  weeklyTime: "10:00",
};

export const WEEKDAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const ICS_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
const PREFS_KEY = "lovemyself_reminders_v1";
const FIRED_KEY = "lovemyself_reminders_fired_v1";

interface NativeBridgeWindow extends Window {
  webkit?: {
    messageHandlers?: {
      lovemyselfReminders?: {
        postMessage: (msg: unknown) => void;
      };
    };
  };
}

export function isNativeMacApp(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as NativeBridgeWindow).webkit?.messageHandlers?.lovemyselfReminders);
}

export function loadReminderPrefs(): ReminderPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_REMINDER_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_REMINDER_PREFS };
    const parsed = JSON.parse(raw) as Partial<ReminderPrefs>;
    return { ...DEFAULT_REMINDER_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_REMINDER_PREFS };
  }
}

export async function saveReminderPrefs(
  prefs: ReminderPrefs
): Promise<{ ok: boolean; backend: "macos-app" | "macos-launchd" | "browser"; message?: string }> {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }

  // 1. Native macOS Swift app (UNUserNotificationCenter)
  if (isNativeMacApp()) {
    try {
      (window as NativeBridgeWindow).webkit!.messageHandlers!.lovemyselfReminders!.postMessage({
        action: "sync",
        ...prefs,
      });
      return {
        ok: true,
        backend: "macos-app",
        message: "Scheduled in macOS Notification Center",
      };
    } catch {
      // fall through
    }
  }

  // 2. Local Mac server (~/Library/LaunchAgents)
  if (!isWebMode()) {
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      });
      if (res.ok) {
        return {
          ok: true,
          backend: "macos-launchd",
          message: "Scheduled in macOS Notification Center",
        };
      }
    } catch {
      // fall through
    }
  }

  return {
    ok: true,
    backend: "browser",
    message: "Saved on this device",
  };
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "denied";
  }
  if (Notification.permission === "granted") return "granted";
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}

export async function sendTestReminder(): Promise<string> {
  if (isNativeMacApp()) {
    (window as NativeBridgeWindow).webkit!.messageHandlers!.lovemyselfReminders!.postMessage({
      action: "test",
    });
    return "Sent native macOS test notification.";
  }

  if (!isWebMode()) {
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      if (res.ok) return "Sent native macOS test notification.";
    } catch {
      // fallback to browser notification
    }
  }

  const perm = await requestBrowserNotificationPermission();
  if (perm === "granted") {
    new Notification("LoveMyself", {
      body: "Take a quiet breath - your reminders are ready.",
      icon: "/icons/icon-192.png",
    });
    return "Test notification sent.";
  }
  return "Browser notifications are blocked - use Add to Calendar (.ics) below for system alerts.";
}

/**
 * Checks once every ~30s while the app/PWA is open and fires gentle browser
 * notifications at the exact chosen minute (deduplicated per calendar day).
 */
export function checkAndFireBrowserReminders(prefs: ReminderPrefs) {
  if (typeof window === "undefined" || isNativeMacApp() || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const currentTime = `${hh}:${mm}`;
  const todayKey = now.toISOString().slice(0, 10);
  const weekday = now.getDay();

  let fired: { daily?: string; weekly?: string } = {};
  try {
    fired = JSON.parse(window.localStorage.getItem(FIRED_KEY) || "{}");
  } catch {
    // ignore
  }

  let changed = false;

  if (prefs.dailyEnabled && prefs.dailyTime === currentTime && fired.daily !== todayKey) {
    new Notification("LoveMyself · Daily Pulse", {
      body: "Take 20 seconds to check in with how you feel today.",
      icon: "/icons/icon-192.png",
    });
    fired.daily = todayKey;
    changed = true;
  }

  if (
    prefs.weeklyEnabled &&
    prefs.weeklyDay === weekday &&
    prefs.weeklyTime === currentTime &&
    fired.weekly !== todayKey
  ) {
    new Notification("LoveMyself · Weekly Check-in", {
      body: "Ready for your 4-minute reflection to update your summary?",
      icon: "/icons/icon-192.png",
    });
    fired.weekly = todayKey;
    changed = true;
  }

  if (changed) {
    try {
      window.localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
    } catch {
      // ignore
    }
  }
}

function formatIcsLocalDate(date: Date, timeHHMM: string): string {
  const [hStr, mStr] = timeHHMM.split(":");
  const yyyy = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}${mo}${dd}T${hStr.padStart(2, "0")}${mStr.padStart(2, "0")}00`;
}

/**
 * Generates an RFC 5545 recurring .ics calendar file so macOS / iOS Calendar
 * fires native notifications even when the browser is closed (zero cloud push).
 */
export function downloadReminderCalendar(prefs: ReminderPrefs) {
  if (typeof window === "undefined") return;
  const origin = window.location.origin;
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";

  const events: string[] = [];

  if (prefs.dailyEnabled) {
    const start = formatIcsLocalDate(now, prefs.dailyTime);
    events.push(
      [
        "BEGIN:VEVENT",
        `UID:lovemyself-daily-${stamp}@lovemyself.app`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${start}`,
        "DURATION:PT5M",
        "RRULE:FREQ=DAILY",
        "SUMMARY:LoveMyself · 20s Daily Pulse",
        `DESCRIPTION:Take 20 seconds to check in with how you feel today.\\n${origin}/check-in`,
        `URL:${origin}/check-in`,
        "BEGIN:VALARM",
        "TRIGGER:PT0M",
        "ACTION:DISPLAY",
        "DESCRIPTION:Time for your 20-second Daily Pulse",
        "END:VALARM",
        "END:VEVENT",
      ].join("\r\n")
    );
  }

  if (prefs.weeklyEnabled) {
    const nextDate = new Date(now);
    const diff = (prefs.weeklyDay - now.getDay() + 7) % 7;
    nextDate.setDate(now.getDate() + diff);
    const start = formatIcsLocalDate(nextDate, prefs.weeklyTime);
    const byDay = ICS_DAYS[prefs.weeklyDay] ?? "SU";
    events.push(
      [
        "BEGIN:VEVENT",
        `UID:lovemyself-weekly-${stamp}@lovemyself.app`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${start}`,
        "DURATION:PT10M",
        `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
        "SUMMARY:LoveMyself · Weekly Check-in",
        `DESCRIPTION:Take your 4-minute reflection to update your summary.\\n${origin}/assessment`,
        `URL:${origin}/assessment`,
        "BEGIN:VALARM",
        "TRIGGER:PT0M",
        "ACTION:DISPLAY",
        "DESCRIPTION:Ready for your 4-minute Weekly Check-in?",
        "END:VALARM",
        "END:VEVENT",
      ].join("\r\n")
    );
  }

  if (events.length === 0) return;

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LoveMyself//Check-In Reminders//EN",
    "CALSCALE:GREGORIAN",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "lovemyself-reminders.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
