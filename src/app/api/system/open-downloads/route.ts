import fs from "fs";
import os from "os";
import path from "path";
import { execFile } from "child_process";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const SAFE_YEARBOOK_FILENAME = /^lovemyself-yearbook-\d{4}\.(pdf|docx|md)$/;

export async function POST(request: Request) {
  if (process.env.VERCEL === "1" || process.env.NEXT_PUBLIC_MIRROR_RUNTIME === "web") {
    return NextResponse.json(
      { error: "Opening local folders is only available in local Mac mode." },
      { status: 400 }
    );
  }

  try {
    let filename = "";
    try {
      const body = (await request.json()) as { filename?: string };
      if (typeof body?.filename === "string" && SAFE_YEARBOOK_FILENAME.test(body.filename)) {
        filename = body.filename;
      }
    } catch {
      // optional body
    }

    const downloadsDir = path.join(os.homedir(), "Downloads");
    if (!fs.existsSync(downloadsDir)) {
      return NextResponse.json({ error: "Downloads folder not found." }, { status: 404 });
    }

    const targetFile = filename ? path.join(downloadsDir, filename) : "";
    const revealExactFile = Boolean(targetFile && fs.existsSync(targetFile));

    if (process.platform === "darwin") {
      await new Promise<void>((resolve, reject) => {
        const args = revealExactFile ? ["-R", targetFile] : [downloadsDir];
        execFile("open", args, (err) => (err ? reject(err) : resolve()));
      });
      return NextResponse.json({ ok: true, revealedFile: revealExactFile });
    }

    if (process.platform === "win32") {
      await new Promise<void>((resolve, reject) => {
        const args = revealExactFile ? [`/select,${targetFile}`] : [downloadsDir];
        execFile("explorer", args, (err) => (err ? reject(err) : resolve()));
      });
      return NextResponse.json({ ok: true, revealedFile: revealExactFile });
    }

    await new Promise<void>((resolve, reject) => {
      execFile("xdg-open", [downloadsDir], (err) => (err ? reject(err) : resolve()));
    });
    return NextResponse.json({ ok: true, revealedFile: false });
  } catch (err) {
    console.error("POST /api/system/open-downloads error:", err);
    return NextResponse.json(
      { error: "Could not open Downloads folder." },
      { status: 500 }
    );
  }
}
