import fs from "fs";
import os from "os";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";

const execFileAsync = promisify(execFile);

export const dynamic = "force-dynamic";

const DAILY_LABEL = "com.lovemyself.reminder.daily";
const WEEKLY_LABEL = "com.lovemyself.reminder.weekly";
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

interface StoredReminderPrefs {
  dailyEnabled: boolean;
  dailyTime: string;
  weeklyEnabled: boolean;
  weeklyDay: number;
  weeklyTime: string;
}

const DEFAULT_PREFS: StoredReminderPrefs = {
  dailyEnabled: false,
  dailyTime: "20:30",
  weeklyEnabled: false,
  weeklyDay: 0,
  weeklyTime: "10:00",
};

function getLaunchAgentsDir(): string {
  const dir = path.join(os.homedir(), "Library", "LaunchAgents");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function buildLaunchdPlist(params: {
  label: string;
  title: string;
  body: string;
  hour: number;
  minute: number;
  weekday?: number;
}): string {
  // Strictly integer schedule values + fixed safe AppleScript strings (zero user string interpolation)
  const appleScript = `display notification "${params.body}" with title "${params.title}" sound name "Glass"`;
  const weekdayXml =
    params.weekday !== undefined
      ? `    <key>Weekday</key>\n    <integer>${params.weekday}</integer>\n`
      : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${params.label}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/osascript</string>
    <string>-e</string>
    <string>${appleScript}</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict>
${weekdayXml}    <key>Hour</key>
    <integer>${params.hour}</integer>
    <key>Minute</key>
    <integer>${params.minute}</integer>
  </dict>
</dict>
</plist>
`;
}

async function unloadAgent(plistPath: string) {
  if (!fs.existsSync(plistPath)) return;
  try {
    await execFileAsync("/bin/launchctl", ["unload", plistPath], { timeout: 5000 });
  } catch {
    // ignore if not currently loaded
  }
  try {
    fs.unlinkSync(plistPath);
  } catch {
    // ignore
  }
}

async function installAgent(plistPath: string, content: string) {
  await unloadAgent(plistPath);
  fs.writeFileSync(plistPath, content, { mode: 0o644 });
  try {
    await execFileAsync("/bin/launchctl", ["load", plistPath], { timeout: 5000 });
  } catch {
    // ignore
  }
}

function readStoredPrefs(): StoredReminderPrefs {
  const sqlite = getSqlite();
  const row = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'reminders_json'")
    .get() as { value: string } | undefined;
  if (!row) return { ...DEFAULT_PREFS };
  try {
    return { ...DEFAULT_PREFS, ...(JSON.parse(row.value) as Partial<StoredReminderPrefs>) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export async function GET() {
  try {
    return NextResponse.json({
      prefs: readStoredPrefs(),
      supported: process.platform === "darwin",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load reminders" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<StoredReminderPrefs> & {
      action?: "test";
    };

    if (body.action === "test") {
      if (process.platform === "darwin") {
        await execFileAsync(
          "/usr/bin/osascript",
          [
            "-e",
            'display notification "Take a quiet breath - your LoveMyself reminders are active." with title "LoveMyself" sound name "Glass"',
          ],
          { timeout: 5000 }
        );
      }
      return NextResponse.json({ ok: true });
    }

    const dailyTime = TIME_RE.test(String(body.dailyTime || ""))
      ? String(body.dailyTime)
      : DEFAULT_PREFS.dailyTime;
    const weeklyTime = TIME_RE.test(String(body.weeklyTime || ""))
      ? String(body.weeklyTime)
      : DEFAULT_PREFS.weeklyTime;
    const weeklyDay = Number.isInteger(Number(body.weeklyDay))
      ? Math.max(0, Math.min(6, Number(body.weeklyDay)))
      : 0;

    const prefs: StoredReminderPrefs = {
      dailyEnabled: Boolean(body.dailyEnabled),
      dailyTime,
      weeklyEnabled: Boolean(body.weeklyEnabled),
      weeklyDay,
      weeklyTime,
    };

    const sqlite = getSqlite();
    sqlite
      .prepare("INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)")
      .run("reminders_json", JSON.stringify(prefs), new Date().toISOString());

    if (process.platform === "darwin") {
      const dir = getLaunchAgentsDir();
      const dailyPlist = path.join(dir, `${DAILY_LABEL}.plist`);
      const weeklyPlist = path.join(dir, `${WEEKLY_LABEL}.plist`);

      if (prefs.dailyEnabled) {
        const [hour, minute] = prefs.dailyTime.split(":").map(Number);
        await installAgent(
          dailyPlist,
          buildLaunchdPlist({
            label: DAILY_LABEL,
            title: "LoveMyself · Daily Pulse",
            body: "Take 20 seconds to check in with how you feel today.",
            hour,
            minute,
          })
        );
      } else {
        await unloadAgent(dailyPlist);
      }

      if (prefs.weeklyEnabled) {
        const [hour, minute] = prefs.weeklyTime.split(":").map(Number);
        await installAgent(
          weeklyPlist,
          buildLaunchdPlist({
            label: WEEKLY_LABEL,
            title: "LoveMyself · Deep Reflection",
            body: "Ready for a calm 4-minute reflection to update your summary?",
            hour,
            minute,
            weekday: prefs.weeklyDay,
          })
        );
      } else {
        await unloadAgent(weeklyPlist);
      }
    }

    return NextResponse.json({ ok: true, prefs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save reminders" },
      { status: 500 }
    );
  }
}
