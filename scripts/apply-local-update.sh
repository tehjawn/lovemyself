#!/usr/bin/env bash
set -euo pipefail

# Safe, detached local updater for LoveMyself Mac installs.
# Pulls fast-forward updates from origin/main, builds BEFORE touching the live server,
# optionally refreshes /Applications/LoveMyself.app if macos/ changed, and restarts cleanly.

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DATA_DIR="${ROOT_DIR}/mirror-data"
STATUS_FILE="${DATA_DIR}/update-status.json"
LOG_FILE="${DATA_DIR}/update.log"
LABEL="com.tehjawn.lovemyself.server"

mkdir -p "$DATA_DIR"
chmod 700 "$DATA_DIR" 2>/dev/null || true

cd "$ROOT_DIR"

STARTED_AT="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
FROM_COMMIT="$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")"
TO_COMMIT="$FROM_COMMIT"
MACOS_REBUILT="false"

write_status() {
  local phase="$1"
  local message="$2"
  local error_msg="${3:-}"
  node -e '
    const fs = require("fs");
    const payload = {
      phase: process.argv[1],
      message: process.argv[2],
      error: process.argv[3] || null,
      startedAt: process.argv[4],
      updatedAt: new Date().toISOString(),
      fromCommit: process.argv[5],
      toCommit: process.argv[6],
      macosRebuilt: process.argv[7] === "true",
    };
    const tmp = process.argv[8] + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, process.argv[8]);
  ' "$phase" "$message" "$error_msg" "$STARTED_AT" "$FROM_COMMIT" "$TO_COMMIT" "$MACOS_REBUILT" "$STATUS_FILE"
}

fail_update() {
  local reason="$1"
  echo "[$(date -u +"%H:%M:%S")] ERROR: $reason" >> "$LOG_FILE"
  write_status "error" "Update paused safely - your current app is still running." "$reason"
  exit 1
}

{
  echo "=========================================="
  echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Starting LoveMyself local update from ${FROM_COMMIT}"
} > "$LOG_FILE"

# 1. Verify clean tracked working tree so we never overwrite local edits
if ! git diff --quiet || ! git diff --cached --quiet; then
  fail_update "You have uncommitted local changes in this repo. Commit or stash them before updating."
fi

# 2. Fetch & fast-forward pull from GitHub origin/main
write_status "pulling" "Downloading the latest update from GitHub..."
if ! git fetch origin main --quiet >> "$LOG_FILE" 2>&1; then
  fail_update "Could not reach GitHub (origin/main). Check your internet connection and try again."
fi

PREV_FULL="$(git rev-parse HEAD)"
if ! git pull --ff-only origin main >> "$LOG_FILE" 2>&1; then
  fail_update "Local branch diverged from origin/main (fast-forward not possible)."
fi

NEW_FULL="$(git rev-parse HEAD)"
TO_COMMIT="$(git rev-parse --short HEAD)"

CHANGED_FILES=""
if [ "$PREV_FULL" != "$NEW_FULL" ]; then
  CHANGED_FILES="$(git diff --name-only "$PREV_FULL" "$NEW_FULL" 2>/dev/null || true)"
fi

# 3. Install dependencies only when package.json or pnpm-lock.yaml changed
if echo "$CHANGED_FILES" | grep -qE '^(package\.json|pnpm-lock\.yaml)$'; then
  write_status "installing" "Updating local packages..."
  if ! pnpm install --frozen-lockfile >> "$LOG_FILE" 2>&1; then
    pnpm install >> "$LOG_FILE" 2>&1 || fail_update "Package install failed. See mirror-data/update.log."
  fi
fi

# 4. Build BEFORE restarting the live server so a build failure never takes the app down
write_status "building" "Building the new version quietly..."
if ! env -u VERCEL -u NEXT_PUBLIC_MIRROR_RUNTIME pnpm build >> "$LOG_FILE" 2>&1; then
  fail_update "Next.js build failed. Your previous build is still running; see mirror-data/update.log."
fi

# 5. Refresh /Applications/LoveMyself.app if macos/ changed and app is installed
if echo "$CHANGED_FILES" | grep -qE '^macos/' && [ -d "/Applications/LoveMyself.app" ]; then
  write_status "rebuilding_mac_app" "Refreshing the native Mac app wrapper..."
  if bash "$ROOT_DIR/scripts/build-mac-app.sh" >> "$LOG_FILE" 2>&1; then
    if [ -d "$ROOT_DIR/dist/LoveMyself.app" ]; then
      rm -rf "/Applications/LoveMyself.app"
      cp -R "$ROOT_DIR/dist/LoveMyself.app" "/Applications/LoveMyself.app"
      MACOS_REBUILT="true"
    fi
  fi
fi

# 6. Restart the local server cleanly
write_status "restarting" "Restarting your local server..."
sleep 0.6

UID_NUM="$(id -u)"
if launchctl print "gui/${UID_NUM}/${LABEL}" >/dev/null 2>&1; then
  echo "[$(date -u +"%H:%M:%S")] Restarting LaunchAgent ${LABEL}" >> "$LOG_FILE"
  launchctl kickstart -k "gui/${UID_NUM}/${LABEL}" >> "$LOG_FILE" 2>&1 || true
else
  echo "[$(date -u +"%H:%M:%S")] Restarting local port 3434 server process" >> "$LOG_FILE"
  OLD_PIDS="$(lsof -ti tcp:3434 -sTCP:LISTEN 2>/dev/null || true)"
  if [ -n "$OLD_PIDS" ]; then
    echo "$OLD_PIDS" | xargs kill -TERM 2>/dev/null || true
    sleep 1.2
    STILL_ALIVE="$(lsof -ti tcp:3434 -sTCP:LISTEN 2>/dev/null || true)"
    if [ -n "$STILL_ALIVE" ]; then
      echo "$STILL_ALIVE" | xargs kill -KILL 2>/dev/null || true
      sleep 0.4
    fi
  fi
  nohup env -u VERCEL -u NEXT_PUBLIC_MIRROR_RUNTIME pnpm start >> "${DATA_DIR}/server.log" 2>&1 < /dev/null &
fi

# Wait briefly for fresh server to answer /api/health
for _ in $(seq 1 25); do
  if curl -fsS --max-time 1 "http://127.0.0.1:3434/api/health" >/dev/null 2>&1; then
    break
  fi
  sleep 0.4
done

write_status "done" "Updated to ${TO_COMMIT} and ready."
echo "[$(date -u +"%H:%M:%S")] Update complete -> ${TO_COMMIT}" >> "$LOG_FILE"
