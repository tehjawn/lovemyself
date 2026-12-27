#!/usr/bin/env python3
"""
Persistent local System-1 decision worker for LoveMyself Talk.
Runs Laya-MLX (aac6fef/laya-mlx) strictly on-device via Apple Silicon MLX.
Protocol: newline-delimited JSON on stdin/stdout.
"""

import contextlib
import json
import os
import sys
import time
import warnings

os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
os.environ.setdefault("TQDM_DISABLE", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
warnings.filterwarnings("ignore")

MODEL_ID = os.environ.get("MIRROR_LAYA_MODEL", "aac6fef/laya-mlx")


def emit(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, separators=(",", ":")) + "\n")
    sys.stdout.flush()


def main() -> None:
    t0 = time.perf_counter()
    # Keep stdout strictly reserved for NDJSON protocol messages
    with contextlib.redirect_stdout(sys.stderr):
        import laya_mlx as laya

        agent = laya.load(
            MODEL_ID,
            pad_to_multiple=32,
            cache_prompts=True,
        )
        # Lightweight single warm-up pass so Metal kernels are ready before the first user turn
        try:
            agent.predict(
                "I took a breath before replying.",
                {
                    "warm": {
                        "type": "noul",
                        "instructions": "Is the user describing a calm pause?",
                    }
                },
            )
        except Exception:
            pass

    load_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    emit({"type": "ready", "model": MODEL_ID, "loadMs": load_ms})

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue

        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            op = req.get("op")

            if op == "health":
                emit({"id": req_id, "ok": True, "model": MODEL_ID})
                continue

            if op == "shutdown":
                emit({"id": req_id, "ok": True})
                break

            if op == "predict":
                state = str(req.get("state", ""))[:1200]
                questions = req.get("questions") or {}
                t_start = time.perf_counter()
                with contextlib.redirect_stdout(sys.stderr):
                    res = agent.predict(state, questions)
                latency_ms = round((time.perf_counter() - t_start) * 1000.0, 1)
                emit(
                    {
                        "id": req_id,
                        "ok": True,
                        "answers": res.get("answers", {}),
                        "latencyMs": latency_ms,
                    }
                )
                continue

            if op == "predict_batch":
                states = [str(s)[:1000] for s in (req.get("states") or [])]
                questions = req.get("questions") or {}
                batch_size = max(1, min(16, int(req.get("batchSize", 8))))
                t_start = time.perf_counter()
                with contextlib.redirect_stdout(sys.stderr):
                    if hasattr(agent, "predict_batch") and len(states) > 1:
                        batch_res = agent.predict_batch(
                            states, questions, batch_size=batch_size
                        )
                        answers_list = [r.get("answers", {}) for r in batch_res]
                    else:
                        answers_list = [
                            agent.predict(s, questions).get("answers", {})
                            for s in states
                        ]
                latency_ms = round((time.perf_counter() - t_start) * 1000.0, 1)
                emit(
                    {
                        "id": req_id,
                        "ok": True,
                        "results": answers_list,
                        "latencyMs": latency_ms,
                    }
                )
                continue

            emit({"id": req_id, "ok": False, "error": f"Unknown op: {op}"})
        except Exception as exc:
            emit({"id": req_id, "ok": False, "error": str(exc)})


if __name__ == "__main__":
    main()
