import fs from "fs";
import path from "path";
import { execFile, spawn } from "child_process";
import { promisify } from "util";
import { NextResponse } from "next/server";
import { ensureDataDirectories } from "@/db";

export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);

export interface UpdateCommitItem {
  hash: string;
  subject: string;
  relativeDate: string;
}

export interface UpdateProgressStatus {
  phase:
    | "idle"
    | "starting"
    | "pulling"
    | "installing"
    | "building"
    | "rebuilding_mac_app"
    | "restarting"
    | "done"
    | "error";
  message: string;
  error: string | null;
  startedAt: string;
  updatedAt: string;
  fromCommit: string;
  toCommit: string;
  macosRebuilt?: boolean;
}

const ACTIVE_PHASES = new Set([
  "starting",
  "pulling",
  "installing",
  "building",
  "rebuilding_mac_app",
  "restarting",
]);

function getStatusFilePath(): string {
  const { root } = ensureDataDirectories();
  return path.join(root, "update-status.json");
}

function readUpdateStatus(): UpdateProgressStatus | null {
  try {
    const p = getStatusFilePath();
    if (!fs.existsSync(p)) return null;
    const raw = fs.readFileSync(p, "utf8");
    return JSON.parse(raw) as UpdateProgressStatus;
  } catch {
    return null;
  }
}

async function runGit(args: string[], timeout = 8000): Promise<string> {
  const { stdout } = await execFileAsync("git", args, {
    cwd: process.cwd(),
    timeout,
    maxBuffer: 512 * 1024,
  });
  return stdout.trim();
}

export async function GET(request: Request) {
  if (process.env.VERCEL === "1" || process.env.NEXT_PUBLIC_MIRROR_RUNTIME === "web") {
    return NextResponse.json(
      { supported: false, reason: "Hosted web mode updates automatically." },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const shouldFetch = url.searchParams.get("fetch") !== "0";
  const updateStatus = readUpdateStatus();

  try {
    const [shortHash, fullHash, branch, subject, committedAt] = await Promise.all([
      runGit(["rev-parse", "--short", "HEAD"]),
      runGit(["rev-parse", "HEAD"]),
      runGit(["rev-parse", "--abbrev-ref", "HEAD"]),
      runGit(["log", "-1", "--pretty=%s"]),
      runGit(["log", "-1", "--pretty=%cr"]),
    ]);

    // Check tracked modifications (untracked local files shouldn't block updates)
    let dirty = false;
    try {
      const diffTracked = await runGit(["status", "--porcelain", "--untracked-files=no"]);
      dirty = diffTracked.length > 0;
    } catch {
      dirty = false;
    }

    let fetchedRemote = false;
    let remoteError: string | null = null;
    if (shouldFetch) {
      try {
        await runGit(["fetch", "origin", "main", "--quiet"], 9000);
        fetchedRemote = true;
      } catch {
        remoteError = "Could not reach GitHub right now (offline or network paused).";
      }
    }

    let latestShortHash = shortHash;
    let behindCount = 0;
    let commits: UpdateCommitItem[] = [];
    let macosChanged = false;

    try {
      latestShortHash = await runGit(["rev-parse", "--short", "origin/main"]);
      const countStr = await runGit(["rev-list", "--count", "HEAD..origin/main"]);
      behindCount = Math.max(0, Number.parseInt(countStr, 10) || 0);

      if (behindCount > 0) {
        const rawLog = await runGit([
          "log",
          "HEAD..origin/main",
          "--pretty=%h%x1f%s%x1f%cr",
          "-n",
          "8",
        ]);
        commits = rawLog
          .split("\n")
          .filter(Boolean)
          .map((line) => {
            const [hash, subj, rel] = line.split("\x1f");
            return {
              hash: hash || "",
              subject: subj || "",
              relativeDate: rel || "",
            };
          });

        const changed = await runGit(["diff", "--name-only", "HEAD..origin/main"]);
        macosChanged = changed.split("\n").some((f) => f.startsWith("macos/"));
      }
    } catch {
      // origin/main not available yet
    }

    const activeUpdate =
      updateStatus &&
      ACTIVE_PHASES.has(updateStatus.phase) &&
      Date.now() - new Date(updateStatus.updatedAt).getTime() < 10 * 60 * 1000;

    return NextResponse.json({
      supported: true,
      branch,
      currentCommit: shortHash,
      currentFullHash: fullHash,
      currentSubject: subject,
      currentRelativeDate: committedAt,
      latestCommit: latestShortHash,
      behindCount,
      hasUpdate: behindCount > 0,
      commits,
      macosChanged,
      dirty,
      canUpdate: !dirty && branch === "main" && !activeUpdate,
      fetchedRemote,
      remoteError,
      updateStatus,
    });
  } catch (err) {
    return NextResponse.json(
      {
        supported: false,
        reason:
          err instanceof Error
            ? err.message
            : "Local git repository not found in this folder.",
        updateStatus,
      },
      { status: 200 }
    );
  }
}

export async function POST() {
  if (process.env.VERCEL === "1" || process.env.NEXT_PUBLIC_MIRROR_RUNTIME === "web") {
    return NextResponse.json(
      { error: "Local updates are only available in the Mac app." },
      { status: 403 }
    );
  }

  const existing = readUpdateStatus();
  if (
    existing &&
    ACTIVE_PHASES.has(existing.phase) &&
    Date.now() - new Date(existing.updatedAt).getTime() < 10 * 60 * 1000
  ) {
    return NextResponse.json(
      { started: false, alreadyRunning: true, updateStatus: existing },
      { status: 202 }
    );
  }

  try {
    const branch = await runGit(["rev-parse", "--abbrev-ref", "HEAD"]);
    if (branch !== "main") {
      return NextResponse.json(
        {
          error: `Local repo is on branch "${branch}". Switch to "main" before auto-updating.`,
        },
        { status: 409 }
      );
    }

    const diffTracked = await runGit(["status", "--porcelain", "--untracked-files=no"]);
    if (diffTracked.length > 0) {
      return NextResponse.json(
        {
          error:
            "You have uncommitted local edits in tracked files. Commit or stash them first so nothing gets overwritten.",
        },
        { status: 409 }
      );
    }

    const fromCommit = await runGit(["rev-parse", "--short", "HEAD"]);
    const scriptPath = path.join(process.cwd(), "scripts", "apply-local-update.sh");
    if (!fs.existsSync(scriptPath)) {
      return NextResponse.json(
        { error: "Updater script (scripts/apply-local-update.sh) is missing." },
        { status: 500 }
      );
    }

    const initialStatus: UpdateProgressStatus = {
      phase: "starting",
      message: "Preparing safe update...",
      error: null,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      fromCommit,
      toCommit: fromCommit,
      macosRebuilt: false,
    };
    fs.writeFileSync(getStatusFilePath(), JSON.stringify(initialStatus, null, 2), {
      mode: 0o600,
    });

    const child = spawn("bash", [scriptPath], {
      cwd: process.cwd(),
      detached: true,
      stdio: "ignore",
      env: {
        ...process.env,
        PATH: `/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH || ""}`,
      },
    });
    child.unref();

    return NextResponse.json(
      { started: true, updateStatus: initialStatus },
      { status: 202 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not start local update.",
      },
      { status: 500 }
    );
  }
}
