#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.tehjawn.lovemyself.server"
PLIST_PATH="$HOME/Library/LaunchAgents/${LABEL}.plist"
LOG_DIR="$ROOT_DIR/mirror-data"
mkdir -p "$HOME/Library/LaunchAgents" "$LOG_DIR"

if [ "${1:-}" = "--uninstall" ]; then
  echo "→ Stopping and removing LoveMyself local background service..."
  launchctl bootout "gui/$(id -u)/${LABEL}" >/dev/null 2>&1 || true
  rm -f "$PLIST_PATH"
  echo "✓ Removed ${PLIST_PATH}"
  exit 0
fi

PNPM_BIN="$(command -v pnpm || echo "/opt/homebrew/bin/pnpm")"
NODE_BIN_DIR="$(dirname "$(command -v node || echo "/opt/homebrew/bin/node")")"

cat > "$PLIST_PATH" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>WorkingDirectory</key>
  <string>${ROOT_DIR}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${PNPM_BIN}</string>
    <string>start</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${NODE_BIN_DIR}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${LOG_DIR}/server.log</string>
  <key>StandardErrorPath</key>
  <string>${LOG_DIR}/server.err.log</string>
</dict>
</plist>
EOF

launchctl bootout "gui/$(id -u)/${LABEL}" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$PLIST_PATH"
launchctl kickstart -k "gui/$(id -u)/${LABEL}" >/dev/null 2>&1 || true

echo ""
echo "✓ LoveMyself local server installed as a macOS LaunchAgent!"
echo "  - Starts automatically on login and auto-restarts if stopped."
echo "  - Running at http://127.0.0.1:3434"
echo "  - Logs: ${LOG_DIR}/server.log"
echo "  - To uninstall anytime: ./scripts/install-local-service.sh --uninstall"
echo ""
