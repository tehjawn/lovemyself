"use client";

import React from "react";
import { AppErrorFallback } from "@/components/AppErrorFallback";

export default function AppRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <AppErrorFallback error={error} reset={reset} />;
}
