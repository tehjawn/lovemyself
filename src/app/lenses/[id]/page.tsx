import React from "react";
import { notFound } from "next/navigation";
import {
  FRAMEWORK_DEFS,
  type FrameworkIconKey,
} from "@/modules/assessment/frameworks";
import { LensDetailView } from "@/modules/lenses/LensDetailView";

export function generateStaticParams() {
  return FRAMEWORK_DEFS.map((f) => ({ id: f.id }));
}

export default async function LensDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const match = FRAMEWORK_DEFS.find((f) => f.id === id);
  if (!match) {
    notFound();
  }
  return <LensDetailView lensId={match.id as FrameworkIconKey} />;
}
