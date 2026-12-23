import { NextResponse } from "next/server";
import { computeAnalytics } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(computeAnalytics());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute analytics" },
      { status: 500 }
    );
  }
}
