import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite, getMirrorPaths } from "@/db";
import { DEFAULT_MATURITY_MARKERS } from "@/db/seed-markers";
import { seedDemoDataset } from "@/db/seed-demo";

export const dynamic = "force-dynamic";

function secureDeleteFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  try {
    const stat = fs.statSync(filePath);
    if (stat.isFile() && stat.size > 0) {
      // Single-pass random overwrite before unlink
      const fd = fs.openSync(filePath, "r+");
      const chunkSize = Math.min(stat.size, 65536);
      let written = 0;
      while (written < stat.size) {
        const len = Math.min(chunkSize, stat.size - written);
        fs.writeSync(fd, crypto.randomBytes(len), 0, len, written);
        written += len;
      }
      fs.fsyncSync(fd);
      fs.closeSync(fd);
    }
    fs.unlinkSync(filePath);
  } catch {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore
    }
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action: "clear_demo" | "seed_demo" | "secure_wipe";
      confirmPhrase?: string;
    };

    const sqlite = getSqlite();
    const paths = getMirrorPaths();

    if (body.action === "clear_demo") {
      const tx = sqlite.transaction(() => {
        sqlite.prepare("DELETE FROM check_ins WHERE is_demo = 1").run();
        sqlite.prepare("DELETE FROM biometrics WHERE is_demo = 1").run();
        sqlite.prepare("DELETE FROM pattern_reviews WHERE is_demo = 1").run();
      });
      tx();
      sqlite.exec("VACUUM;");
      return NextResponse.json({ ok: true, message: "Demo records cleared." });
    }

    if (body.action === "seed_demo") {
      const res = seedDemoDataset(sqlite);
      return NextResponse.json({
        ok: true,
        message: res.seeded
          ? `Seeded ${res.count} local demo check-ins and Oura metrics.`
          : "Records already exist; clear first to re-seed demo dataset.",
      });
    }

    if (body.action === "secure_wipe") {
      if (body.confirmPhrase !== "WIPE MIRROR") {
        return NextResponse.json(
          { error: 'Confirmation phrase must equal "WIPE MIRROR".' },
          { status: 400 }
        );
      }

      // Overwrite & unlink local media files, exports, and cached TTS clips
      const audioCacheDir = path.join(paths.root, "audio-cache");
      for (const dir of [paths.mediaDir, paths.exportsDir, audioCacheDir]) {
        if (fs.existsSync(dir)) {
          for (const file of fs.readdirSync(dir)) {
            secureDeleteFile(path.join(dir, file));
          }
        }
      }

      const now = new Date().toISOString();
      const tx = sqlite.transaction(() => {
        sqlite.prepare("DELETE FROM linguistic_analyses").run();
        sqlite.prepare("DELETE FROM check_ins").run();
        sqlite.prepare("DELETE FROM biometrics").run();
        sqlite.prepare("DELETE FROM pattern_reviews").run();
        sqlite.prepare("DELETE FROM marker_history").run();
        sqlite.prepare("DELETE FROM maturity_markers").run();
        sqlite.prepare("DELETE FROM maturity_assessments").run();
        sqlite.prepare("DELETE FROM practice_sessions").run();
        try {
          sqlite.prepare("DELETE FROM small_wins").run();
        } catch {
          // ignore if table not yet initialized
        }
        try {
          sqlite.prepare("DELETE FROM soft_spots").run();
        } catch {
          // ignore if table not yet initialized
        }
        try {
          sqlite.prepare("DELETE FROM custom_scenarios").run();
          sqlite.prepare("DELETE FROM talk_messages").run();
          sqlite.prepare("DELETE FROM talk_sessions").run();
        } catch {
          // ignore if tables not yet initialized
        }

        const insertMarker = sqlite.prepare(`
          INSERT INTO maturity_markers (id, number, sign, status, takeaway, notes, category, updated_at)
          VALUES (?, ?, ?, ?, ?, '', ?, ?)
        `);
        for (const m of DEFAULT_MATURITY_MARKERS) {
          insertMarker.run(m.id, m.number, m.sign, m.status, m.takeaway, m.category, now);
        }
      });
      tx();
      sqlite.exec("VACUUM;");

      return NextResponse.json({
        ok: true,
        message: "Secure wipe completed. All journals, biometrics, reviews, and media files were overwritten and erased.",
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Management action failed" },
      { status: 500 }
    );
  }
}
