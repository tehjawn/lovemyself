"use client";

import dynamic from "next/dynamic";
import { isWebMode } from "@/lib/webStore";

const WebMobileTalkStage = dynamic(
  () => import("./WebMobileTalkStage").then((m) => m.WebMobileTalkStage),
  {
    ssr: false,
    loading: () => (
      <div className="max-w-3xl mx-auto space-y-4 py-4">
        <div className="h-12 w-full rounded-2xl mirror-shimmer" />
        <div className="h-72 w-full rounded-3xl mirror-shimmer" />
      </div>
    ),
  }
);

const DesktopTalkView = dynamic(
  () => import("./TalkView").then((m) => m.TalkView),
  {
    ssr: false,
    loading: () => (
      <div className="max-w-3xl mx-auto space-y-4 py-4">
        <div className="h-12 w-full rounded-2xl mirror-shimmer" />
        <div className="h-72 w-full rounded-3xl mirror-shimmer" />
      </div>
    ),
  }
);

export function TalkRouteClient() {
  if (isWebMode()) {
    return <WebMobileTalkStage />;
  }
  return <DesktopTalkView />;
}
