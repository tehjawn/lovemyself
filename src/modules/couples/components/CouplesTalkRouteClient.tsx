"use client";

import dynamic from "next/dynamic";
import { formatPartnerLabels, getPersonalNames } from "@/lib/appSpace";
import { isWebMode } from "@/lib/webStore";

const WebMobileTalkStage = dynamic(
  () =>
    import("@/modules/talk/WebMobileTalkStage").then(
      (m) => m.WebMobileTalkStage
    ),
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

const DesktopCouplesTalkView = dynamic(
  () => import("./CouplesTalkView").then((m) => m.CouplesTalkView),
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

export function CouplesTalkRouteClient() {
  if (isWebMode()) {
    const labels = formatPartnerLabels(getPersonalNames());
    return (
      <div className="flex-1 min-h-0 overflow-y-auto -mx-3 px-4 sm:-mx-4 sm:px-6 py-4">
        <WebMobileTalkStage couplesContext={{ pairTitle: labels.pairTitle }} />
      </div>
    );
  }
  return <DesktopCouplesTalkView />;
}
