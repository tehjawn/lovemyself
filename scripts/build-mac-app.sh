#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
APP_BUNDLE="$DIST_DIR/LoveMyself.app"
DMG_PATH="$DIST_DIR/LoveMyself-macOS.dmg"
DMG_STAGE="$DIST_DIR/dmg-stage"

echo "→ Building native macOS LoveMyself.app (Apple Silicon arm64)..."
rm -rf "$APP_BUNDLE" "$DMG_STAGE" "$DMG_PATH"
mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources"

# Generate icons if missing
if [ ! -f "$ROOT_DIR/macos/LoveMyself.icns" ]; then
  (cd "$ROOT_DIR" && swift scripts/generate-icons.swift && iconutil -c icns macos/LoveMyself.iconset -o macos/LoveMyself.icns && rm -rf macos/LoveMyself.iconset)
fi

swiftc \
  -O \
  -parse-as-library \
  -target arm64-apple-macosx13.0 \
  -framework AppKit \
  -framework WebKit \
  -framework UserNotifications \
  "$ROOT_DIR/macos/LoveMyselfApp.swift" \
  -o "$APP_BUNDLE/Contents/MacOS/LoveMyself"

cp "$ROOT_DIR/macos/Info.plist" "$APP_BUNDLE/Contents/Info.plist"
cp "$ROOT_DIR/macos/LoveMyself.icns" "$APP_BUNDLE/Contents/Resources/LoveMyself.icns"

# Ad-hoc sign so macOS allows local launch & notifications cleanly
codesign --force --deep --sign - "$APP_BUNDLE" >/dev/null 2>&1 || true

echo "→ Packaging LoveMyself-macOS.dmg..."
mkdir -p "$DMG_STAGE"
cp -R "$APP_BUNDLE" "$DMG_STAGE/LoveMyself.app"
ln -s /Applications "$DMG_STAGE/Applications"

hdiutil create \
  -volname "LoveMyself" \
  -srcfolder "$DMG_STAGE" \
  -ov \
  -format UDZO \
  "$DMG_PATH" >/dev/null

rm -rf "$DMG_STAGE"

echo "✓ Built:"
ls -lh "$DMG_PATH"
echo "  App bundle: $APP_BUNDLE"
