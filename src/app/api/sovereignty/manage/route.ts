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
      action: "clear_demo" | "seed_demo" | "secure_wipe" | "vacuum";
      confirmPhrase?: string;
    };

    const sqlite = getSqlite();
    const paths = getMirrorPaths();

    if (body.action === "vacuum") {
      const measureDbBytes = () => {
        let total = 0;
        for (const suffix of ["", "-wal", "-shm"]) {
          const p = `${paths.dbPath}${suffix}`;
          try {
            if (fs.existsSync(p)) total += fs.statSync(p).size;
          } catch {
            // ignore
          }
        }
        return total;
      };

      const beforeBytes = measureDbBytes();
      // Remove any stale temporary files
      let tmpRemoved = 0;
      if (fs.existsSync(paths.tmpDir)) {
        for (const file of fs.readdirSync(paths.tmpDir)) {
          try {
            fs.unlinkSync(path.join(paths.tmpDir, file));
            tmpRemoved++;
          } catch {
            // ignore
          }
        }
      }

      sqlite.exec("PRAGMA wal_checkpoint(TRUNCATE);");
      sqlite.exec("VACUUM;");
      sqlite.exec("PRAGMA optimize;");

      const afterBytes = measureDbBytes();
      const savedBytes = Math.max(0, beforeBytes - afterBytes);
      return NextResponse.json({
        ok: true,
        beforeBytes,
        afterBytes,
        savedBytes,
        tmpRemoved,
        message:
          savedBytes > 0
            ? `Database compacted and optimized (${(savedBytes / 1024).toFixed(1)} KB reclaimed).`
            : "Database vacuumed and indexes optimized - already compact.",
      });
    }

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

      // Overwrite & unlink local media files, exports, temp audio, and cached TTS clips
      const audioCacheDir = path.join(paths.root, "audio-cache");
      const tmpDir = path.join(paths.root, "tmp");
      for (const dir of [paths.mediaDir, paths.exportsDir, audioCacheDir, tmpDir]) {
        if (fs.existsSync(dir)) {
          for (const file of fs.readdirSync(dir)) {
            secureDeleteFile(path.join(dir, file));
          }
        }
      }

      // Clear in-memory Kokoro TTS RAM cache as well
      if (globalThis.__mirrorTtsMemCache) {
        globalThis.__mirrorTtsMemCache.clear();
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

        const optionalTables = [
          "small_wins",
          "epiphanies",
          "soft_spots",
          "custom_scenarios",
          "talk_messages",
          "talk_sessions",
          "couples_talk_messages",
          "couples_talk_sessions",
          "couples_pass_reveals",
          "couples_practice",
          "couples_loops",
          "couples_appreciations",
          "couples_assessments",
          "couples_pulses",
          "couples_spaces",
          "couples_profile",
        ];
        for (const tbl of optionalTables) {
          try {
            sqlite.prepare(`DELETE FROM ${tbl}`).run();
          } catch {
            // ignore if table not yet initialized
          }
        }
        try {
          sqlite
            .prepare("DELETE FROM app_settings WHERE key = 'epiphany_library_state_v1'")
            .run();
        } catch {
          // ignore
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
      // Truncate WAL journal so deleted rows cannot persist in mirror.db-wal
      sqlite.pragma("wal_checkpoint(TRUNCATE)");
      sqlite.exec("VACUUM;");

      return NextResponse.json({
        ok: true,
        message:
          "Secure wipe completed. All LoveMyself & LoveOurselves journals, talks, biometrics, reviews, and media files were overwritten and erased.",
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
