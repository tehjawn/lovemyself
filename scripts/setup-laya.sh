#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${MIRROR_DATA_DIR:-$ROOT_DIR/mirror-data}"
MODELS_DIR="$DATA_DIR/models"
VENV_DIR="$MODELS_DIR/laya-venv"
CACHE_DIR="$MODELS_DIR/laya-cache"

mkdir -p "$MODELS_DIR" "$CACHE_DIR"

if ! command -v uv >/dev/null 2>&1; then
  echo "Error: 'uv' is required to set up the isolated laya-mlx environment (brew install uv)." >&2
  exit 1
fi

echo "Creating isolated Python 3.12 environment for Laya-MLX at $VENV_DIR..."
uv venv --python 3.12 --allow-existing "$VENV_DIR"

echo "Installing laya-mlx..."
uv pip install --python "$VENV_DIR/bin/python" --upgrade laya-mlx

echo "Verifying Laya-MLX and caching checkpoint (aac6fef/laya-mlx)..."
HF_HOME="$CACHE_DIR" TRANSFORMERS_CACHE="$CACHE_DIR" XDG_CACHE_HOME="$CACHE_DIR" \
  HF_HUB_DISABLE_PROGRESS_BARS=1 TQDM_DISABLE=1 \
  "$VENV_DIR/bin/python" -c '
import time, laya_mlx as laya
t0 = time.perf_counter()
agent = laya.load("aac6fef/laya-mlx", pad_to_multiple=32, cache_prompts=True)
t_load = (time.perf_counter() - t0) * 1000
t1 = time.perf_counter()
res = agent.predict(
    "Actually I paused for 10 minutes instead of sending a sharp text back today!",
    {
        "intent": {
            "type": "choice",
            "instructions": "What does the user need right now?",
            "criteria": {
                "listen": "Warm listening and emotional reflection.",
                "roleplay": "Practice or rehearse a conversation with someone.",
                "coaching": "Concrete phrasing options or advice on what to say.",
                "grounding": "Immediate calming because of acute panic, racing heart, or inability to breathe.",
            },
        },
        "flooding": {
            "type": "score",
            "instructions": "How emotionally overwhelmed or flooded does the user sound?",
            "criteria": ["Calm", "Mildly tense", "Moderately stressed", "Very upset", "Acutely flooded"],
        },
        "suggest_win": {
            "type": "noul",
            "instructions": "Is the user describing a moment of restraint, growth, or a small win worth celebrating?",
        },
    },
)
t_warm = (time.perf_counter() - t1) * 1000
t2 = time.perf_counter()
res2 = agent.predict(
    "My chest is super tight and I cannot stop spiralling right now.",
    {
        "intent": {
            "type": "choice",
            "instructions": "What does the user need right now?",
            "criteria": {
                "listen": "Warm listening and emotional reflection.",
                "roleplay": "Practice or rehearse a conversation with someone.",
                "coaching": "Concrete phrasing options or advice on what to say.",
                "grounding": "Immediate calming because of acute panic, racing heart, or inability to breathe.",
            },
        },
        "flooding": {
            "type": "score",
            "instructions": "How emotionally overwhelmed or flooded does the user sound?",
            "criteria": ["Calm", "Mildly tense", "Moderately stressed", "Very upset", "Acutely flooded"],
        },
        "suggest_win": {
            "type": "noul",
            "instructions": "Is the user describing a moment of restraint, growth, or a small win worth celebrating?",
        },
    },
)
t_hot = (time.perf_counter() - t2) * 1000
print(f"Loaded in {t_load:.0f}ms | First pass: {t_warm:.1f}ms | Steady-state pass: {t_hot:.1f}ms")
print("Sample 1:", res["answers"])
print("Sample 2:", res2["answers"])
'
