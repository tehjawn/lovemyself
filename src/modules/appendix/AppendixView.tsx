"use client";

import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_PEACE, SPRING_PILL, TRANSITION_PAGE, TRANSITION_TAB } from "@/lib/motion";
import {
  ArrowUpRight,
  ChevronDown,
  Compass,
  Layers,
  Search,
  Sparkles,
  UserRound,
  Waves,
  X,
} from "lucide-react";
import { ArchetypeIcon } from "@/components/ArchetypeIcons";
import { PageHeader } from "@/components/PageHeader";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { ReflectionArchetypesMap } from "@/components/ReflectionArchetypesMap";
import { DimensionIcon, FrameworkIcon } from "@/components/SemanticIcons";
import { sfx } from "@/lib/sfx";
import { ARCHETYPE_GUIDES } from "@/modules/assessment/archetypes";
import {
  DIMENSION_TOOLTIPS,
  FRAMEWORK_DEFS,
  LENS_CATEGORIES,
} from "@/modules/assessment/frameworks";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import {
  APPENDIX_CONCEPTS,
  CONCEPT_GROUPS,
  LANGUAGE_SIGNAL_GLOSSARY,
  type ConceptGroup,
} from "@/modules/appendix/appendixData";

type AppendixTab = "concepts" | "archetypes" | "lenses" | "dimensions" | "signals";

const TABS: {
  id: AppendixTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "concepts", label: "Concepts", icon: Sparkles },
  { id: "archetypes", label: "7 Archetypes", icon: UserRound },
  { id: "lenses", label: "14 Lenses", icon: Compass },
  { id: "dimensions", label: "6 Skills", icon: Layers },
  { id: "signals", label: "App Signals", icon: Waves },
];

export function AppendixView() {
  const [tab, setTab] = useState<AppendixTab>("concepts");
  const [conceptGroup, setConceptGroup] = useState<ConceptGroup | "all">("all");
  const [query, setQuery] = useState("");
  const [expandedMobileKey, setExpandedMobileKey] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const initial = sp.get("q");
    if (initial) setQuery(initial);

    const onQuery = (ev: Event) => {
      const detail = (ev as CustomEvent<{ q?: string }>).detail;
      if (detail?.q) setQuery(detail.q);
    };
    window.addEventListener("lovemyself:appendix-query", onQuery);
    return () => {
      window.removeEventListener("lovemyself:appendix-query", onQuery);
    };
  }, []);

  const deferredQuery = useDeferredValue(query);
  const q = deferredQuery.trim().toLowerCase();

  const matchedConcepts = useMemo(() => {
    return APPENDIX_CONCEPTS.filter((c) => {
      if (!q && conceptGroup !== "all" && c.group !== conceptGroup) return false;
      if (!q) return true;
      return (
        c.term.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.cue.toLowerCase().includes(q)
      );
    });
  }, [q, conceptGroup]);

  const matchedLenses = useMemo(() => {
    if (!q) return FRAMEWORK_DEFS;
    return FRAMEWORK_DEFS.filter(
      (f) =>
        f.plainTitle.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        f.shortTag.toLowerCase().includes(q) ||
        f.tooltip.toLowerCase().includes(q)
    );
  }, [q]);

  const matchedDimensions = useMemo(() => {
    if (!q) return ASSESSMENT_DIMENSIONS;
    return ASSESSMENT_DIMENSIONS.filter(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        d.shortLabel.toLowerCase().includes(q) ||
        DIMENSION_TOOLTIPS[d.id].toLowerCase().includes(q)
    );
  }, [q]);

  const matchedArchetypes = useMemo(() => {
    if (!q) return ARCHETYPE_GUIDES;
    return ARCHETYPE_GUIDES.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.drivenBy.toLowerCase().includes(q) ||
        a.exampleBehavior.toLowerCase().includes(q) ||
        a.nextShift.toLowerCase().includes(q)
    );
  }, [q]);

  const matchedSignals = useMemo(() => {
    if (!q) return LANGUAGE_SIGNAL_GLOSSARY;
    return LANGUAGE_SIGNAL_GLOSSARY.filter(
      (s) =>
        s.label.toLowerCase().includes(q) || s.summary.toLowerCase().includes(q)
    );
  }, [q]);

  const totalSearchHits =
    matchedConcepts.length +
    matchedArchetypes.length +
    matchedLenses.length +
    matchedDimensions.length +
    matchedSignals.length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-5xl mx-auto space-y-5 sm:space-y-8 pb-8"
    >
      {/* Quiet Header + Compact Search */}
      <PageHeader
        hideTitleOnMobile
        stackActionsOnMobile
        eyebrow="Reference"
        title="Appendix"
        subtitle="A quiet pocket glossary of concepts, lenses, and visual cues used across the app."
        actions={
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter terms or lenses..."
              className="mirror-input h-9 w-full rounded-full pl-9 pr-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        }
      />

      {/* Unified Search Results View when filtering */}
      {q ? (
        <section className="space-y-6">
          <div className="text-xs text-zinc-500">
            {totalSearchHits} {totalSearchHits === 1 ? "entry" : "entries"} matching &ldquo;{query.trim()}&rdquo;
          </div>

          {totalSearchHits === 0 ? (
            <div className="mirror-card rounded-3xl p-8 text-center text-xs text-zinc-400">
              Nothing matched that word - try &ldquo;vulnerability&rdquo;, &ldquo;support group&rdquo;, &ldquo;boundaries&rdquo;, or &ldquo;flooding&rdquo;.
            </div>
          ) : (
            <div className="space-y-6">
              {matchedConcepts.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Concepts ({matchedConcepts.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchedConcepts.map((c) => {
                      const g = CONCEPT_GROUPS.find((x) => x.id === c.group);
                      return (
                        <div key={c.id} className="mirror-card rounded-2xl p-4 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-serif-soft text-base text-zinc-100">
                              {c.term}
                            </span>
                            {g && (
                              <span className="inline-flex items-center gap-1.5 text-[10px] text-zinc-500">
                                <span className={`h-1.5 w-1.5 rounded-full ${g.dot}`} />
                                {g.label.split(" ")[0]}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-300 leading-relaxed">{c.summary}</p>
                          <p className="text-[11px] text-zinc-500 pt-1 border-t border-[var(--border-subtle)]/60">
                            {c.cue}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchedArchetypes.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Reflection Archetypes ({matchedArchetypes.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchedArchetypes.map((a) => (
                      <Link
                        key={a.name}
                        href="/emotional-age?tab=archetypes"
                        onClick={() => sfx.tick(540)}
                        className="group mirror-card rounded-2xl p-4 hover:border-[var(--border-strong)] transition space-y-2 block"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.05] text-emerald-300 shrink-0">
                              <ArchetypeIcon name={a.name} className="h-5 w-5" />
                            </span>
                            <div className="min-w-0">
                              <div className="font-serif-soft text-sm text-zinc-100 group-hover:text-zinc-50 truncate">
                                {a.name}
                              </div>
                              <div className="text-[10px] text-zinc-500">
                                Age {a.ageRange} · {a.scoreRange}
                              </div>
                            </div>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                          {a.summary}
                        </p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {matchedLenses.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Lenses ({matchedLenses.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {matchedLenses.map((fw) => (
                      <Link
                        key={fw.id}
                        href={`/lenses/${fw.id}`}
                        onClick={() => sfx.tick(540)}
                        className="group mirror-card rounded-2xl p-4 hover:border-[var(--border-strong)] transition space-y-2 block"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-200 shrink-0">
                              <FrameworkIcon id={fw.id} className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="font-serif-soft text-sm text-zinc-100 group-hover:text-zinc-50 truncate">
                                {fw.plainTitle}
                              </div>
                              <div className="text-[10px] text-zinc-500">{fw.shortTag}</div>
                            </div>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                          {fw.tooltip}
                        </p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {matchedDimensions.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Core Skills ({matchedDimensions.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchedDimensions.map((d) => (
                      <div key={d.id} className="mirror-card rounded-2xl p-4 flex items-start gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-200 shrink-0">
                          <DimensionIcon dimension={d.id} className="h-4.5 w-4.5" />
                        </span>
                        <div className="space-y-1 min-w-0">
                          <div className="font-serif-soft text-base text-zinc-100">{d.shortLabel}</div>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            {DIMENSION_TOOLTIPS[d.id]}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {matchedSignals.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Language Signals ({matchedSignals.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchedSignals.map((sig) => (
                      <div key={sig.label} className="mirror-card rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${sig.bar}`} />
                          <span className="text-sm font-medium text-zinc-100">{sig.label}</span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{sig.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Calm 4-Tab Pill Switcher */}
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs max-w-full sm:w-fit">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    sfx.tick(520);
                  }}
                  className={`relative shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 font-medium transition-colors cursor-pointer ${
                    active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="appendix-tab"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-zinc-100"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {/* TAB 1: CONCEPTS */}
            {tab === "concepts" && (
              <motion.section
                key="appendix-concepts"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={TRANSITION_TAB}
                className="space-y-4 sm:space-y-5"
              >
                <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConceptGroup("all");
                      sfx.tick(490);
                    }}
                    className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                      conceptGroup === "all"
                        ? "bg-white/[0.1] text-zinc-100 font-medium"
                        : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    All ({APPENDIX_CONCEPTS.length})
                  </button>
                  {CONCEPT_GROUPS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setConceptGroup(g.id);
                        sfx.tick(520);
                      }}
                      className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                        conceptGroup === g.id
                          ? "bg-white/[0.1] text-zinc-100 font-medium"
                          : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${g.dot}`} />
                      {g.label}
                    </button>
                  ))}
                </div>

                {/* Mobile Compact Accordion List (< sm) */}
                <div className="sm:hidden mirror-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {matchedConcepts.map((c) => {
                    const g = CONCEPT_GROUPS.find((x) => x.id === c.group);
                    const key = `concept:${c.id}`;
                    const isOpen = expandedMobileKey === key;
                    return (
                      <div key={c.id} className="transition-colors">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => {
                            setExpandedMobileKey((curr) => (curr === key ? null : key));
                            sfx.tick(isOpen ? 460 : 540);
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer active:bg-white/[0.03]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {g && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${g.dot}`}
                                aria-hidden
                              />
                            )}
                            <span className="font-serif-soft text-[15px] text-zinc-100 truncate">
                              {c.term}
                            </span>
                          </div>
                          <ChevronDown
                            className={`h-4 w-4 text-zinc-500 shrink-0 transition-transform duration-200 ${
                              isOpen ? "rotate-180 text-zinc-200" : ""
                            }`}
                          />
                        </button>
                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: "auto" }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.24, ease: EASE_PEACE }}
                              className="overflow-hidden"
                            >
                              <div className="px-4 pb-4 pt-0.5 space-y-2.5">
                                <p className="text-xs text-zinc-300 leading-relaxed">
                                  {c.summary}
                                </p>
                                <p className="text-[11px] text-zinc-500 pt-1.5 border-t border-[var(--border-subtle)]/60">
                                  {c.cue}
                                </p>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop 2-Column Concept Cards (sm+) */}
                <div className="hidden sm:grid sm:grid-cols-2 gap-3">
                  {matchedConcepts.map((c) => {
                    const g = CONCEPT_GROUPS.find((x) => x.id === c.group);
                    return (
                      <div
                        key={c.id}
                        className="mirror-card rounded-2xl p-5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="font-serif-soft text-base text-zinc-100">
                            {c.term}
                          </h2>
                          {g && (
                            <span
                              className="inline-flex items-center gap-1.5 text-[10px] text-zinc-500 shrink-0"
                              title={g.label}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${g.dot}`} />
                              {g.label.split(" ")[0]}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-300 leading-relaxed">
                          {c.summary}
                        </p>
                        <p className="text-[11px] text-zinc-500 pt-1.5 border-t border-[var(--border-subtle)]/60">
                          {c.cue}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </motion.section>
            )}

            {/* TAB 2: 14 LENSES */}
            {tab === "lenses" && (
              <motion.section
                key="appendix-lenses"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={TRANSITION_TAB}
                className="space-y-6"
              >
                {LENS_CATEGORIES.map((cat) => {
                  const items = matchedLenses.filter((f) => f.category === cat.id);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat.id} className="space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-zinc-400">
                          {cat.label}
                        </h2>
                        <span className="text-[11px] text-zinc-500">{cat.hint}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {items.map((fw) => (
                          <Link
                            key={fw.id}
                            href={`/lenses/${fw.id}`}
                            onClick={() => sfx.tick(540)}
                            className="group mirror-card rounded-2xl p-4 hover:border-[var(--border-strong)] transition space-y-2.5 block"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-200 shrink-0 group-hover:scale-105 transition-transform">
                                  <FrameworkIcon id={fw.id} className="h-4.5 w-4.5" />
                                </span>
                                <div className="min-w-0">
                                  <div className="font-serif-soft text-sm text-zinc-100 group-hover:text-zinc-50 truncate">
                                    {fw.plainTitle}
                                  </div>
                                  <div className="text-[10px] text-zinc-500 truncate">
                                    {fw.name}
                                  </div>
                                </div>
                              </div>
                              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                            </div>
                            <p className="text-xs text-zinc-400 leading-relaxed">
                              {fw.tooltip}
                            </p>
                          </Link>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </motion.section>
            )}

            {/* TAB 3: 6 CORE SKILLS */}
            {tab === "dimensions" && (
              <motion.section
                key="appendix-dimensions"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={TRANSITION_TAB}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {matchedDimensions.map((dim) => (
                    <div
                      key={dim.id}
                      className="mirror-card rounded-2xl p-5 flex items-start gap-3.5"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-300 shrink-0">
                        <DimensionIcon dimension={dim.id} className="h-5 w-5" />
                      </span>
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <h2 className="font-serif-soft text-lg text-zinc-100">
                            {dim.shortLabel}
                          </h2>
                          <span className="text-[11px] text-zinc-500">{dim.label}</span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {DIMENSION_TOOLTIPS[dim.id]}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.section>
            )}

            {/* TAB 4: APP VISUAL SIGNALS & GLYPHS */}
            {tab === "signals" && (
              <motion.section
                key="appendix-signals"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={TRANSITION_TAB}
                className="space-y-6"
              >
                {/* Looping Status Glyphs Legend */}
                <div className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-serif-soft text-lg text-zinc-100">
                      Motion Glyphs
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Hand-drawn cues used across Patterns, Today&apos;s wave, and Our Loops.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        stage: "tender" as const,
                        title: "Active / Heavy",
                        desc: "Tangled wave - catches you off guard or feels intense right now.",
                      },
                      {
                        stage: "noticing" as const,
                        title: "Noticing / Shifting",
                        desc: "Wavy flow - catching it sooner and pausing more often.",
                      },
                      {
                        stage: "softening" as const,
                        title: "Steadier / Calm",
                        desc: "Steady breathing ring - grounded, calm, and settles faster.",
                      },
                    ].map((g) => (
                      <div
                        key={g.stage}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <PatternStatusGlyph
                            stage={g.stage}
                            className="h-6 w-6"
                            showTooltip={false}
                          />
                          <span className="text-sm font-medium text-zinc-100">
                            {g.title}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {g.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5 Language Reflection Signals */}
                <div className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-serif-soft text-lg text-zinc-100">
                      Language Signals
                    </h2>
                    <p className="text-xs text-zinc-400">
                      What local reflections listen for in your voice and written notes.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {LANGUAGE_SIGNAL_GLOSSARY.map((sig) => (
                      <div
                        key={sig.label}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${sig.bar}`} />
                          <span className="text-xs font-medium text-zinc-100">
                            {sig.label}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {sig.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.section>
            )}
            {/* 5. Reflection Archetypes */}
            {tab === "archetypes" && (
              <motion.section
                key="tab-archetypes"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={TRANSITION_TAB}
                className="space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-xl">
                    Snapshots of how you are responding right now - never fixed personality labels.
                  </p>
                  <Link
                    href="/emotional-age?tab=archetypes"
                    onClick={() => sfx.tick(540)}
                    className="inline-flex items-center gap-1.5 text-xs text-emerald-300 hover:text-emerald-200 transition shrink-0"
                  >
                    <span>Open in Maturity Map</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <ReflectionArchetypesMap layout="page" />
              </motion.section>
            )}
          </AnimatePresence>
        </>
      )}
    </motion.div>
  );
}
