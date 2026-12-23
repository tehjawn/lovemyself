#!/usr/bin/env bash
set -euo pipefail

echo ""
echo "  LoveMyself — Offline Apple Silicon Mac Setup"
echo "  100% local SQLite · Ollama · whisper.cpp · Kokoro-82M voice"
echo ""

# 1. Check Homebrew
if ! command -v brew >/dev/null 2>&1; then
  echo "Homebrew is required. Install it from https://brew.sh and re-run ./setup-mac.sh"
  exit 1
fi

# 2. Install local offline engines
echo "→ Installing local dependencies (node, pnpm, ffmpeg, whisper-cpp, ollama)..."
brew install node pnpm ffmpeg whisper-cpp ollama >/dev/null 2>&1 || true

# 3. Start Ollama service locally
echo "→ Starting Ollama locally..."
brew services start ollama >/dev/null 2>&1 || true
sleep 2

# 4. Auto-pick the best quantized Qwen model for this Mac's unified memory
RAM_BYTES=$(sysctl -n hw.memsize 2>/dev/null || echo 17179869184)
RAM_GB=$((RAM_BYTES / 1024 / 1024 / 1024))
if [ "$RAM_GB" -ge 24 ]; then
  OLLAMA_MODEL="qwen2.5:14b"
else
  OLLAMA_MODEL="qwen2.5:7b"
fi

echo "→ Detected ${RAM_GB} GB unified memory — pulling ${OLLAMA_MODEL} for offline reflections..."
ollama pull "$OLLAMA_MODEL"

# 5. Download offline whisper.cpp small.en model
mkdir -p mirror-data/models
WHISPER_MODEL="mirror-data/models/ggml-small.en.bin"
if [ ! -f "$WHISPER_MODEL" ]; then
  echo "→ Downloading offline whisper.cpp transcription model (ggml-small.en.bin)..."
  curl -L --progress-bar \
    "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin" \
    -o "$WHISPER_MODEL"
fi

# 6. Install JS deps and build
echo "→ Installing app dependencies..."
pnpm install

echo "→ Pre-caching offline Kokoro-82M neural voice model..."
HF_HOME="$(pwd)/mirror-data/models/kokoro" \
XDG_CACHE_HOME="$(pwd)/mirror-data/models/kokoro" \
node --input-type=module -e '
  import { KokoroTTS } from "kokoro-js";
  await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
  console.log("  Kokoro-82M voice model cached locally.");
' || echo "  (Kokoro will cache automatically on first voice playback)"

echo "→ Building LoveMyself..."
OLLAMA_MODEL="$OLLAMA_MODEL" pnpm build

echo "→ Installing native /Applications/LoveMyself.app..."
chmod +x scripts/build-mac-app.sh
if ./scripts/build-mac-app.sh >/dev/null 2>&1; then
  rm -rf "/Applications/LoveMyself.app"
  cp -R "dist/LoveMyself.app" "/Applications/LoveMyself.app"
  echo "  Installed /Applications/LoveMyself.app (open from Spotlight or Dock anytime)"
fi

echo ""
echo "✓ Setup complete! Launching LoveMyself..."
echo ""

(sleep 2 && (open -a "/Applications/LoveMyself.app" 2>/dev/null || open "http://127.0.0.1:3434")) &
OLLAMA_MODEL="$OLLAMA_MODEL" pnpm start
