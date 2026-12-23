import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getMirrorPaths } from "@/db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const safeName = path.basename(filename);
  const fullPath = path.join(getMirrorPaths().mediaDir, safeName);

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
      "Cache-Control": "private, no-store",
    },
  });
}
