"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, HeartHandshake, Phone, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";

export default function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-12">
      <PageHeader
        eyebrow="Terms & Safety"
        title="Terms of Use & Safety Notice"
        subtitle="Clear, human expectations so you always know what LoveMyself is for."
        actions={
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.07] px-3.5 text-xs text-zinc-200 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Summary
          </Link>
        }
      />

      {/* Always-clear Crisis & Safety Support */}
      <section className="rounded-3xl border border-rose-400/30 bg-rose-500/[0.07] p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-rose-100">
          <Phone className="h-4 w-4 text-rose-300 shrink-0" />
          <h2 className="font-serif-soft text-lg">If you are in crisis or feel unsafe right now</h2>
        </div>
        <p className="text-sm text-zinc-200 leading-relaxed">
          LoveMyself is not monitored by clinicians and cannot respond to emergencies. If you are
          having thoughts of self-harm, feeling unable to stay safe, or experiencing abuse or
          violence, please reach out to real human support:
        </p>
        <ul className="space-y-1.5 text-sm text-zinc-100 leading-relaxed">
          <li>
            <strong className="font-medium">US &amp; Canada Suicide &amp; Crisis Lifeline:</strong>{" "}
            Call or text <strong className="font-semibold">988</strong> (free, confidential, 24/7)
          </li>
          <li>
            <strong className="font-medium">US National Domestic Violence Hotline:</strong>{" "}
            Call <strong className="font-semibold">800-799-7233</strong> or text{" "}
            <strong className="font-semibold">START</strong> to{" "}
            <strong className="font-semibold">88788</strong> (free, confidential, 24/7)
          </li>
          <li>
            <strong className="font-medium">Outside the US &amp; Canada:</strong>{" "}
            Find free, confidential local helplines at{" "}
            <a
              href="https://findahelpline.com"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-dotted underline-offset-4 hover:text-white"
            >
              findahelpline.com
            </a>
          </li>
        </ul>
      </section>

      <div className="space-y-4">
        <section className="mirror-card rounded-3xl p-6 space-y-2.5">
          <div className="flex items-center gap-2.5 text-zinc-100">
            <HeartHandshake className="h-4 w-4 text-emerald-300 shrink-0" />
            <h2 className="font-serif-soft text-lg">Personal reflection tool, not therapy</h2>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            LoveMyself and LoveOurselves are private self-reflection and communication practice
            tools for adults (18+, or 16+ with parental awareness; not intended for children under
            13). Nothing in this app is medical advice, psychological diagnosis, couples therapy,
            or a substitute for a licensed professional.
          </p>
        </section>

        <section className="mirror-card rounded-3xl p-6 space-y-2.5">
          <div className="flex items-center gap-2.5 text-zinc-100">
            <ShieldAlert className="h-4 w-4 text-amber-300 shrink-0" />
            <h2 className="font-serif-soft text-lg">Fair use, backups &amp; availability</h2>
          </div>
          <ul className="space-y-2 text-sm text-zinc-300 leading-relaxed list-disc pl-5">
            <li>
              <strong className="font-medium text-zinc-100">Your responsibility for backups:</strong>{" "}
              Because your entries stay on your own device by default, you are responsible for
              exporting backups or enabling sync before clearing browser storage or switching
              devices.
            </li>
            <li>
              <strong className="font-medium text-zinc-100">Respect the sync relay:</strong>{" "}
              Optional encrypted cloud sync is rate-limited and capped to personal reflection data.
              Do not automate bulk uploads, probe endpoints, or attempt to disrupt service for
              others.
            </li>
            <li>
              <strong className="font-medium text-zinc-100">Provided as-is:</strong>{" "}
              LoveMyself is offered in good faith &ldquo;as is&rdquo; without warranties of
              uninterrupted availability.
            </li>
          </ul>
        </section>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5 text-xs text-zinc-500">
        <span>Updated December 2026</span>
        <div className="flex items-center gap-4">
          <Link href="/privacy" className="hover:text-zinc-200 transition">
            Privacy &amp; Data
          </Link>
          <a
            href="https://github.com/tehjawn/lovemyself/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-zinc-200 transition"
          >
            Share feedback
          </a>
        </div>
      </footer>
    </div>
  );
}
