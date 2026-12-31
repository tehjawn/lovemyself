"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, HardDrive, Lock, ShieldCheck, Smartphone } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-12">
      <PageHeader
        eyebrow="Privacy"
        title="How Your Data Stays Yours"
        subtitle="Plain English, zero legalese. LoveMyself is built so your private thoughts stay on your own device."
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

      <div className="space-y-4">
        <section className="mirror-card rounded-3xl p-6 space-y-2.5">
          <div className="flex items-center gap-2.5 text-zinc-100">
            <HardDrive className="h-4 w-4 text-emerald-300 shrink-0" />
            <h2 className="font-serif-soft text-lg">Stored locally on this device by default</h2>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            In the web app, your check-ins, reflections, patterns, small wins, epiphanies,
            yearbooks, and LoveOurselves notes live in your browser&apos;s local storage
            (<code className="text-xs text-zinc-200">localStorage</code> and IndexedDB). There are
            no user accounts, no third-party analytics, no advertising pixels, and no tracking
            cookies.
          </p>
        </section>

        <section className="mirror-card rounded-3xl p-6 space-y-2.5">
          <div className="flex items-center gap-2.5 text-zinc-100">
            <Smartphone className="h-4 w-4 text-amber-300 shrink-0" />
            <h2 className="font-serif-soft text-lg">Browser storage and keeping backups</h2>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            Because we do not keep a copy of your journal on our servers, clearing your browser
            cookies/site data will erase your entries. On iPhone and iPad, Safari may also clear
            website storage after 7 days of inactivity unless you add LoveMyself to your Home
            Screen.
          </p>
          <p className="text-sm text-zinc-400 leading-relaxed">
            To protect multi-week history and Yearbooks, add the app to your Home Screen, export a
            JSON backup anytime in{" "}
            <Link href="/vault?section=data" className="text-zinc-200 underline decoration-dotted underline-offset-4">
              Settings -&gt; Data &amp; Storage
            </Link>
            , or enable optional encrypted sync.
          </p>
        </section>

        <section className="mirror-card rounded-3xl p-6 space-y-2.5">
          <div className="flex items-center gap-2.5 text-zinc-100">
            <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
            <h2 className="font-serif-soft text-lg">Optional encrypted sync &amp; custom AI</h2>
          </div>
          <ul className="space-y-2 text-sm text-zinc-300 leading-relaxed list-disc pl-5">
            <li>
              <strong className="font-medium text-zinc-100">Encrypted Cloud Sync (off by default):</strong>{" "}
              If you turn on cross-device sync, your device encrypts a compact snapshot using
              AES-256-GCM before uploading ciphertext to our sync relay. We cannot read your
              entries, and you can delete your remote encrypted copy anytime in Settings.
            </li>
            <li>
              <strong className="font-medium text-zinc-100">Built-in Offline Talk &amp; Draft Checker:</strong>{" "}
              Runs 100% inside your browser without sending your messages anywhere.
            </li>
            <li>
              <strong className="font-medium text-zinc-100">Optional Custom API / Home Computer AI:</strong>{" "}
              If you manually enter an API key or home Ollama URL inside Talk settings, your prompts
              go directly from your browser to the endpoint you configured, governed by that
              provider&apos;s privacy policy.
            </li>
          </ul>
        </section>

        <section className="mirror-card rounded-3xl p-6 space-y-2.5">
          <div className="flex items-center gap-2.5 text-zinc-100">
            <Lock className="h-4 w-4 text-zinc-300 shrink-0" />
            <h2 className="font-serif-soft text-lg">What Privacy Lock does (and does not do)</h2>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            The optional Privacy Lock PIN is a casual screen lock designed to keep passersby from
            glancing at an open tab. In web browsers, it does not encrypt browser storage at rest.
            If you share a device or need strong physical security, rely on your phone or
            computer&apos;s built-in device passcode and full-disk encryption.
          </p>
        </section>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5 text-xs text-zinc-500">
        <span>Updated December 2026</span>
        <div className="flex items-center gap-4">
          <Link href="/terms" className="hover:text-zinc-200 transition">
            Terms &amp; Safety Notice
          </Link>
          <Link href="/vault" className="hover:text-zinc-200 transition">
            Settings
          </Link>
        </div>
      </footer>
    </div>
  );
}
