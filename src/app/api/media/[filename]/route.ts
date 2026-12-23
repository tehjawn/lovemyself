import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getMirrorPaths } from "@/db";

export const dynamic = "force-dynamic";

const SAFE_MEDIA_RE = /^mirror-\d+-[a-f0-9]+\.(webm|mp4|wav)$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const safeName = path.basename(filename);

  if (!SAFE_MEDIA_RE.test(safeName)) {
    return NextResponse.json({ error: "Invalid media filename" }, { status: 400 });
  }

  const mediaDir = path.resolve(getMirrorPaths().mediaDir);
  const fullPath = path.resolve(mediaDir, safeName);
  if (!fullPath.startsWith(`${mediaDir}${path.sep}`)) {
    return NextResponse.json({ error: "Invalid media path" }, { status: 400 });
  }

  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "Media file not found" }, { status: 404 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const contentType =
    ext === ".mp4"
      ? "video/mp4"
      : ext === ".wav"
        ? "audio/wav"
        : "audio/webm";

  const buffer = fs.readFileSync(fullPath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
