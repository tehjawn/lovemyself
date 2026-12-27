"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  FileJson,
  FileText,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { OurselvesVennMark } from "@/components/BrandSpaceSwitcher";
import {
  formatPairTitle,
  getPersonalNames,
  subscribePersonalNames,
} from "@/lib/appSpace";
import {
  archiveCouplesSpace,
  createCouplesSpace,
  deleteCouplesSpace,
  loadCouplesSpacesState,
  restoreCouplesSpace,
  selectCouplesSpace,
  toggleOurselvesHidden,
  triggerCouplesSpaceExport,
  updateCouplesSpace,
  type CouplesSpacesState,
} from "@/lib/couplesStore";
import { sfx } from "@/lib/sfx";
import type { CouplesSpaceSummary } from "@/modules/couples/types";

function summarizeCounts(sp: CouplesSpaceSummary): string {
  const c = sp.counts;
  const parts: string[] = [];
  if (c.pulses > 0) parts.push(`${c.pulses} ${c.pulses === 1 ? "pulse" : "pulses"}`);
  if (c.loops > 0) parts.push(`${c.loops} ${c.loops === 1 ? "loop" : "loops"}`);
  if (c.appreciations > 0) {
    parts.push(`${c.appreciations} ${c.appreciations === 1 ? "appreciation" : "appreciations"}`);
  }
  if (c.passReveals > 0) parts.push(`${c.passReveals} reveal${c.passReveals === 1 ? "" : "s"}`);
  if (c.assessments > 0) parts.push(`${c.assessments} check-in${c.assessments === 1 ? "" : "s"}`);
  if (c.talkSessions > 0) parts.push(`${c.talkSessions} talk${c.talkSessions === 1 ? "" : "s"}`);
  return parts.length > 0 ? parts.slice(0, 3).join(" · ") : "Fresh chapter";
}

export function CouplesSpacesCard({
  onStatus,
}: {
  onStatus?: (msg: string) => void;
}) {
  const router = useRouter();
  const [state, setState] = useState<CouplesSpacesState | null>(null);
  const [myName, setMyName] = useState("");
  const [busy, setBusy] = useState(false);

  // Create new chapter form
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState("");
  const [newLabel, setNewLabel] = useState("");

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPartner, setEditPartner] = useState("");
  const [editLabel, setEditLabel] = useState("");

  // Inline confirmations (archive or permanent delete)
  const [confirmAction, setConfirmAction] = useState<{
    spaceId: string;
    type: "archive" | "delete";
  } | null>(null);

  // Archived past chapters tucked quietly behind disclosure
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    setMyName(getPersonalNames().myName);
    const unsubNames = subscribePersonalNames((n) => setMyName(n.myName));
    loadCouplesSpacesState().then(setState);
    return unsubNames;
  }, []);

  const notify = (msg: string) => {
    sfx.chime();
    onStatus?.(msg);
  };

  const handleToggleVisible = async () => {
    if (!state || busy) return;
    setBusy(true);
    try {
      const nextHidden = !state.ourselvesHidden;
      const next = await toggleOurselvesHidden(nextHidden);
      setState(next);
      sfx.tick(nextHidden ? 460 : 600);
      onStatus?.(
        nextHidden
          ? "LoveOurselves is paused and hidden from your switcher. Nothing was deleted."
          : "LoveOurselves is visible in your switcher again."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const next = await createCouplesSpace({
        partnerName: newPartnerName.trim(),
        label: newLabel.trim(),
        makeActive: true,
      });
      setState(next);
      setNewPartnerName("");
      setNewLabel("");
      setCreatingOpen(false);
      notify(
        newPartnerName.trim()
          ? `Started a fresh LoveOurselves chapter with ${newPartnerName.trim()}.`
          : "Started a fresh LoveOurselves chapter."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent, spaceId: string) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const next = await updateCouplesSpace(spaceId, {
        partnerName: editPartner.trim(),
        label: editLabel.trim(),
      });
      setState(next);
      setEditingId(null);
      notify("Updated chapter details.");
    } finally {
      setBusy(false);
    }
  };

  const handleOpenSpace = async (spaceId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await selectCouplesSpace(spaceId);
      setState(next);
      sfx.spaceShift("ourselves");
      router.push("/us");
    } finally {
      setBusy(false);
    }
  };

  const handleArchive = async (spaceId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await archiveCouplesSpace(spaceId);
      setState(next);
      setConfirmAction(null);
      notify("Chapter archived quietly. You can export, restore, or delete it anytime.");
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (spaceId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await restoreCouplesSpace(spaceId, true);
      setState(next);
      notify("Chapter restored and made active.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (spaceId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await deleteCouplesSpace(spaceId);
      setState(next);
      setConfirmAction(null);
      notify("Relationship chapter permanently removed. LoveMyself stays untouched.");
    } finally {
      setBusy(false);
    }
  };

  const spaces = state?.spaces || [];
  const activeSpaces = spaces.filter((s) => s.status === "active");
  const archivedSpaces = spaces.filter((s) => s.status === "archived");
  const hidden = Boolean(state?.ourselvesHidden);

  return (
    <section id="spaces" className="mirror-card rounded-3xl p-6 space-y-5">
      {/* Header & Visibility Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/10 shrink-0 mt-0.5">
            <OurselvesVennMark compact />
          </div>
          <div className="space-y-0.5">
            <h2 className="font-serif-soft text-lg text-zinc-100">
              LoveOurselves Spaces
            </h2>
            <p className="text-xs text-zinc-400 max-w-xl leading-relaxed">
              Each 1-on-1 relationship lives in its own chapter. Pause, archive, export, or start
              fresh anytime - LoveMyself always stays completely separate.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs text-zinc-400">
            {hidden ? "Paused" : "Visible"}
          </span>
          <button
            type="button"
            role="switch"
            aria-label="Show LoveOurselves in switcher"
            aria-checked={!hidden}
            disabled={busy || !state}
            onClick={handleToggleVisible}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition cursor-pointer disabled:opacity-50 ${
              !hidden
                ? "border-emerald-400/50 bg-emerald-500/30"
                : "border-[var(--border-strong)] bg-white/[0.04]"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full transition-transform ${
                !hidden
                  ? "translate-x-6 bg-emerald-300"
                  : "translate-x-1 bg-zinc-400"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Paused banner when hidden */}
      {hidden && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-xs text-zinc-400 leading-relaxed">
          LoveOurselves is tucked away from your space switcher and quick search. None of your
          entries were deleted - toggle back on or start a new chapter whenever you&apos;re ready.
        </div>
      )}

      {/* Active Chapters */}
      <div className="space-y-2.5">
        {activeSpaces.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-white/[0.015] px-4 py-5 text-center space-y-2">
            <div className="text-xs text-zinc-300">No active shared chapters right now</div>
            <p className="text-[11px] text-zinc-500 max-w-sm mx-auto">
              Whenever you want a private 1-on-1 space with someone, start a clean chapter below.
            </p>
          </div>
        ) : (
          activeSpaces.map((sp) => {
            const isCurrent = state?.activeSpaceId === sp.id;
            const isEditing = editingId === sp.id;
            const pendingConfirm = confirmAction?.spaceId === sp.id ? confirmAction : null;
            const pairTitle = formatPairTitle(myName, sp.partnerName);

            return (
              <div
                key={sp.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3"
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => void handleSaveEdit(e, sp.id)}
                    className="space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="space-y-1 block">
                        <span className="text-[11px] text-zinc-400">Partner&apos;s first name</span>
                        <input
                          type="text"
                          value={editPartner}
                          onChange={(e) => setEditPartner(e.target.value)}
                          placeholder="e.g., Alex"
                          maxLength={32}
                          autoFocus
                          className="mirror-input w-full rounded-xl px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-[11px] text-zinc-400">Optional tag</span>
                        <input
                          type="text"
                          value={editLabel}
                          onChange={(e) => setEditLabel(e.target.value)}
                          placeholder="e.g., Partner, Dating, Close friend"
                          maxLength={32}
                          className="mirror-input w-full rounded-xl px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                        />
                      </label>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-full px-3.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" /> Save
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-zinc-100 truncate">
                          {pairTitle}
                        </span>
                        {sp.label && (
                          <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-300">
                            {sp.label}
                          </span>
                        )}
                        {activeSpaces.length > 1 && isCurrent && !hidden && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {summarizeCounts(sp)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!hidden && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleOpenSpace(sp.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition cursor-pointer"
                        >
                          Open <ArrowUpRight className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(sp.id);
                          setEditPartner(sp.partnerName);
                          setEditLabel(sp.label || "");
                          setConfirmAction(null);
                          sfx.tick(520);
                        }}
                        title="Rename partner or tag"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-white/[0.05] transition cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerCouplesSpaceExport(sp.id, "markdown");
                          sfx.tick(580);
                        }}
                        title="Export this chapter as Markdown"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-white/[0.05] transition cursor-pointer"
                      >
                        <FileText className="h-3 w-3" /> MD
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerCouplesSpaceExport(sp.id, "json");
                          sfx.tick(580);
                        }}
                        title="Export this chapter as JSON"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-white/[0.05] transition cursor-pointer"
                      >
                        <FileJson className="h-3 w-3" /> JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmAction(
                            pendingConfirm?.type === "archive"
                              ? null
                              : { spaceId: sp.id, type: "archive" }
                          );
                          sfx.tick(460);
                        }}
                        title="Close & archive this chapter"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] text-zinc-300 hover:text-amber-200 hover:border-amber-400/30 transition cursor-pointer"
                      >
                        <Archive className="h-3 w-3" /> Close
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmAction(
                            pendingConfirm?.type === "delete"
                              ? null
                              : { spaceId: sp.id, type: "delete" }
                          );
                          sfx.tick(440);
                        }}
                        title="Delete only this chapter"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:text-rose-300 hover:border-rose-400/30 transition cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Gentle inline confirmation for Archive or Delete */}
                {pendingConfirm && (
                  <div
                    className={`rounded-xl border px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                      pendingConfirm.type === "delete"
                        ? "border-rose-500/30 bg-rose-500/[0.06] text-rose-100"
                        : "border-amber-400/25 bg-amber-500/[0.06] text-amber-100"
                    }`}
                  >
                    <p className="leading-relaxed">
                      {pendingConfirm.type === "delete"
                        ? `Permanently delete "${pairTitle}" and its shared entries? Your LoveMyself space and any other chapters stay untouched.`
                        : `Close and archive "${pairTitle}"? It will be tucked quietly under Past Chapters (and if no other chapters are active, LoveOurselves will pause automatically).`}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="rounded-full px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          pendingConfirm.type === "delete"
                            ? void handleDelete(sp.id)
                            : void handleArchive(sp.id)
                        }
                        className={`rounded-full px-4 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                          pendingConfirm.type === "delete"
                            ? "bg-rose-500 text-white hover:bg-rose-400"
                            : "bg-amber-300 text-zinc-950 hover:bg-amber-200"
                        }`}
                      >
                        {pendingConfirm.type === "delete" ? "Delete chapter" : "Close chapter"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Start a new chapter / Add another 1-on-1 dyadic space */}
      {creatingOpen ? (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[var(--border-strong)] bg-white/[0.025] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-zinc-100">
              Start a new 1-on-1 chapter
            </div>
            <button
              type="button"
              onClick={() => setCreatingOpen(false)}
              className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
              aria-label="Cancel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={newPartnerName}
              onChange={(e) => setNewPartnerName(e.target.value)}
              placeholder="Their first name (e.g., Sam)"
              maxLength={32}
              autoFocus
              className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Optional tag (Partner, Dating, Close friend...)"
              maxLength={32}
              className="mirror-input w-full rounded-xl px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-500">
              Completely clean slate - past chapters never carry over.
            </span>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> Create chapter
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setCreatingOpen(true);
              sfx.tick(540);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-4 py-2 text-xs font-medium text-zinc-200 transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {activeSpaces.length === 0
              ? "Start a fresh chapter"
              : "Add another 1-on-1 space"}
          </button>

          {activeSpaces.length > 1 && (
            <span className="text-[11px] text-zinc-500">
              Switch between active spaces anytime from the top-left menu.
            </span>
          )}
        </div>
      )}

      {/* Past Chapters (Archived) — hidden behind progressive disclosure by default */}
      {archivedSpaces.length > 0 && (
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
          <button
            type="button"
            onClick={() => {
              setShowArchived((v) => !v);
              sfx.tick(480);
            }}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>
              Past chapters ({archivedSpaces.length})
            </span>
            {showArchived ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {showArchived && (
            <div className="space-y-2.5">
              {archivedSpaces.map((sp) => {
                const pairTitle = formatPairTitle(myName, sp.partnerName);
                const pendingDelete =
                  confirmAction?.spaceId === sp.id && confirmAction.type === "delete";
                return (
                  <div
                    key={sp.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-col gap-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-zinc-300 truncate">
                            {pairTitle}
                          </span>
                          {sp.label && (
                            <span className="rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-500">
                              {sp.label}
                            </span>
                          )}
                          {sp.archivedAt && (
                            <span className="text-[10px] text-zinc-500">
                              Archived {sp.archivedAt.slice(0, 10)}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {summarizeCounts(sp)}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            triggerCouplesSpaceExport(sp.id, "markdown");
                            sfx.tick(580);
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.05] transition cursor-pointer"
                        >
                          <FileText className="h-3 w-3" /> Export MD
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerCouplesSpaceExport(sp.id, "json");
                            sfx.tick(580);
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.05] transition cursor-pointer"
                        >
                          <FileJson className="h-3 w-3" /> JSON
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRestore(sp.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-emerald-200 hover:border-emerald-400/30 transition cursor-pointer"
                        >
                          <ArchiveRestore className="h-3 w-3" /> Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmAction(
                              pendingDelete ? null : { spaceId: sp.id, type: "delete" }
                            );
                            sfx.tick(440);
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-400 hover:text-rose-300 hover:border-rose-400/30 transition cursor-pointer"
                          title="Delete permanently"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {pendingDelete && (
                      <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.06] px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-rose-100">
                        <span>
                          Permanently delete archived chapter &ldquo;{pairTitle}&rdquo;? This cannot
                          be undone.
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmAction(null)}
                            className="rounded-full px-3 py-1 text-xs text-zinc-300 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(sp.id)}
                            className="rounded-full bg-rose-500 text-white hover:bg-rose-400 px-3.5 py-1 text-xs font-medium cursor-pointer"
                          >
                            Delete permanently
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
