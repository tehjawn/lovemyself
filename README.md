# LoveMyself

A calm, private emotional maturity mirror designed to help you notice patterns, practice grounded communication, and watch yourself grow over time.

**100% private by design:** Zero accounts, zero cloud database, zero tracking. Every reflection stays strictly on your own device.

## Use Instantly in Your Browser

Visit **[lovemyself-phi.vercel.app](https://lovemyself-phi.vercel.app)** from any device (Mac, Windows, or phone).

- Everything you enter is stored exclusively in your browser's local storage.
- Includes the **Scorecard**, **30-question Weekly Quiz** (6 dimensions & 14 psychological lenses), **Daily Pulse**, **Practice** scenarios, **20 Signs of Emotional Maturity**, **Trends**, **Ambient Notes**, **478-pt Face Mesh**, and one-click JSON/Markdown export.

---

## Install on macOS (Apple Silicon)

### Option A: Native Mac App (`.dmg`, ~1 MB — Menu Bar + Native Notifications)

Download **`LoveMyself-macOS.dmg`** from [GitHub Releases](https://github.com/tehjawn/lovemyself/releases/latest), drag **LoveMyself** into **Applications**, and open it.

- Includes a native macOS Dock icon, **Menu Bar** quick launcher, and **macOS Notification Center** daily/weekly reminders (works even when the window is closed).
- Automatically connects to your local offline server (`127.0.0.1:3434`) if installed, or runs privately in on-device browser mode out of the box.
- *(Note: Because this open-source build is ad-hoc signed, right-click → **Open** on first launch if macOS prompts.)*

### Option B: Run Fully Offline on Apple Silicon Mac (Full Local AI Stack)

Want offline **neural Voice Guide (`Kokoro-82M` — Nicole, Bella, Sky, Emma)**, local **audio/video transcription (`whisper.cpp` Metal)**, local **LLM reflections (`Ollama` + `Qwen 2.5`)**, and a single local **SQLite** vault folder?

Run one command on your Mac:

```bash
git clone https://github.com/tehjawn/lovemyself.git
cd lovemyself
chmod +x setup-mac.sh
./setup-mac.sh
```

The installer automatically:
1. Installs `pnpm`, `ffmpeg`, `whisper-cpp`, and `ollama` via Homebrew
2. Selects `qwen2.5:14b` (24 GB+ RAM) or `qwen2.5:7b` (8–16 GB RAM)
3. Downloads the offline `whisper.cpp` and `Kokoro-82M` models into `./mirror-data/models/`
4. Builds and launches LoveMyself locally at `http://127.0.0.1:3434`

After initial setup, start it anytime with:

```bash
pnpm start
```

---

## What's Inside

- **Scorecard (`/`)** — Visual 6-dimension radar, hairline bars, archetype, weekly focus script, and 14 psychological lenses with hover tooltips.
- **Daily (`/check-in`)** — 20-second Daily Pulse (Calm → Overwhelmed + 3 reflections) and Biometric Video/Audio Deep Dive with local MediaPipe face mesh.
- **Weekly Quiz (`/assessment`)** — 30 intuitive behavioral-frequency questions across 6 dimensions with a tactile 5-circle scale and helpful scripts.
- **Practice (`/practice`)** — 60-second branching everyday conversations to rehearse calm, honest responses.
- **Trends (`/insights`)** — Growth charts, 20 Signs of Emotional Maturity, Oura sleep/HRV correlation, and local Pattern Reviews.
- **Vault & Setup (`/vault`)** — Oura CSV/JSON import, one-click JSON/Markdown backup, and full local erase.

---

*Note: LoveMyself is a private self-reflection tool for personal growth—not a clinical diagnosis or substitute for professional therapy.*
