"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Unlink,
} from "lucide-react";
import {
  deleteCloudVaultAndUnlink,
  enableNewCloudSync,
  getCloudSyncState,
  linkCloudSyncKey,
  previewCloudVault,
  runCloudSync,
  subscribeCloudSyncState,
  unlinkCloudSyncDevice,
  type CloudSyncState,
  type CloudVaultPreview,
} from "@/lib/cloudSync";
import { buildMymoriPairingUrl, buildPairingUrl } from "@/lib/cloudSyncCrypto";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "not synced yet";
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 15) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function CloudSyncCard({ onSynced }: { onSynced?: () => void }) {
  const [syncState, setSyncState] = useState<CloudSyncState>(() => getCloudSyncState());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Pair existing device flow (before enabled)
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkInput, setLinkInput] = useState("");
  const [linkPreview, setLinkPreview] = useState<CloudVaultPreview | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);

  // Active state UI
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [savedToPasswordsHint, setSavedToPasswordsHint] = useState(false);
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  useEffect(() => {
    return subscribeCloudSyncState(setSyncState);
  }, []);

  // Generate crisp scannable QR code whenever syncKey is active
  useEffect(() => {
    if (!syncState.enabled || !syncState.syncKey) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    const pairingUrl = buildPairingUrl(syncState.syncKey);
    import("qrcode")
      .then((mod) =>
        mod.default.toDataURL(pairingUrl, {
          width: 240,
          margin: 2,
          errorCorrectionLevel: "M",
          color: {
            dark: "#1d1a17",
            light: "#f6f2eb",
          },
        })
      )
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [syncState.enabled, syncState.syncKey]);

  const handleEnableNew = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await enableNewCloudSync();
      if (res.ok) {
        sfx.chime();
        setNotice(
          "Private Sync is on. Point your phone's camera at the QR code below to connect it."
        );
        showCalmToast({
          message: "Private Sync is ready - scan the QR code with your phone",
          tone: "sage",
        });
        onSynced?.();
      } else {
        setError(
          res.error ||
            "Sync key created, but we couldn't reach the relay right now. It will sync automatically once online."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not turn on Private Sync.");
    } finally {
      setBusy(false);
    }
  };

  const handleCheckExistingKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkInput.trim() || linkBusy) return;
    setLinkBusy(true);
    setError(null);
    setLinkPreview(null);
    try {
      const preview = await previewCloudVault(linkInput);
      setLinkPreview(preview);
      sfx.tick(580);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check that Recovery Key.");
    } finally {
      setLinkBusy(false);
    }
  };

  const handleConfirmLink = async () => {
    if (!linkPreview || linkBusy) return;
    setLinkBusy(true);
    setError(null);
    try {
      const res = await linkCloudSyncKey(linkPreview.syncKey);
      if (res.ok) {
        sfx.chime();
        setLinkOpen(false);
        setLinkInput("");
        setLinkPreview(null);
        setNotice(
          res.addedTotal > 0
            ? `Connected and merged ${res.addedTotal} item(s). Both devices will now stay quietly in sync.`
            : "Connected. Both devices are now quietly in sync."
        );
        showCalmToast({
          message:
            res.addedTotal > 0
              ? `Devices synced - merged ${res.addedTotal} item(s) privately`
              : "Devices synced and up to date",
          tone: "sage",
        });
        onSynced?.();
      } else {
        setError(res.error || "Could not finish syncing right now.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not link this device.");
    } finally {
      setLinkBusy(false);
    }
  };

  const handleSyncNow = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runCloudSync({ forcePush: true });
      if (res.ok) {
        sfx.tick(620);
        setNotice(
          res.addedTotal > 0
            ? `Synced cleanly - pulled ${res.addedTotal} new update(s).`
            : "Everything is up to date."
        );
        onSynced?.();
      } else {
        setError(res.error || "Couldn't reach the sync relay right now.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyKey = async () => {
    if (!syncState.syncKey) return;
    try {
      await navigator.clipboard.writeText(syncState.syncKey);
      setCopiedKey(true);
      sfx.tick(600);
      setTimeout(() => setCopiedKey(false), 2200);
    } catch {
      setError("Could not copy automatically - tap the eye icon to copy it manually.");
    }
  };

  const handleCopyPairingLink = async () => {
    if (!syncState.syncKey) return;
    const url = buildPairingUrl(syncState.syncKey);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      sfx.tick(600);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setError("Could not copy pairing link.");
    }
  };

  const handleNativeShare = async () => {
    if (!syncState.syncKey || typeof navigator === "undefined" || !navigator.share) return;
    const url = buildPairingUrl(syncState.syncKey);
    try {
      await navigator.share({
        title: "LoveMyself Private Sync Link",
        text: "Open this private link on your other device to pair it with LoveMyself (keep this link private).",
        url,
      });
    } catch {
      // user cancelled share sheet
    }
  };

  const handleSaveToPasswords = (e: React.FormEvent) => {
    e.preventDefault();
    sfx.tick(560);
    setSavedToPasswordsHint(true);
    setTimeout(() => setSavedToPasswordsHint(false), 5000);
  };

  const handleUnlink = () => {
    unlinkCloudSyncDevice();
    setConfirmUnlink(false);
    setNotice("Stopped syncing on this device. All your local entries are untouched.");
    sfx.tick(460);
  };

  const handleDeleteCloud = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteCloudVaultAndUnlink();
      setConfirmDeleteCloud(false);
      setNotice("Deleted the encrypted cloud copy. All your local entries remain safely on this device.");
      sfx.tick(460);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete cloud copy.");
    } finally {
      setBusy(false);
    }
  };

  const canNativeShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  const statusPill = (() => {
    if (!syncState.enabled) return null;
    if (syncState.status === "syncing") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-200">
          <RefreshCw className="h-3 w-3 animate-spin" />
          Syncing...
        </span>
      );
    }
    if (syncState.status === "offline") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
          <CloudOff className="h-3 w-3" />
          Offline · saved locally
        </span>
      );
    }
    if (syncState.status === "error") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
          <CloudOff className="h-3 w-3" />
          Paused · local safe
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-200">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Synced · {formatRelativeTime(syncState.lastSyncedAt)}
      </span>
    );
  })();

  return (
    <section className="mirror-card rounded-3xl p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 shrink-0">
            <Cloud className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif-soft text-lg text-zinc-100">
                Private Device Sync
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-500/[0.08] px-2 py-0.5 text-[10px] font-medium text-emerald-300/90">
                <ShieldCheck className="h-3 w-3" />
                Zero-Knowledge
              </span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed max-w-2xl">
              Keep your phone and computer quietly in sync without an account or email.
              Everything is locked with AES-256 encryption on your device before it leaves -
              nobody else can ever read it.
            </p>
          </div>
        </div>

        {statusPill}
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {(error || syncState.lastError) && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          {error || syncState.lastError}
        </div>
      )}

      {/* OFF STATE */}
      {!syncState.enabled ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleEnableNew}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer disabled:opacity-50"
            >
              <QrCode className="h-3.5 w-3.5" />
              {busy ? "Creating private vault..." : "Turn on Private Sync"}
            </button>

            <button
              type="button"
              onClick={() => {
                setLinkOpen((v) => !v);
                setError(null);
                sfx.tick(500);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-4 py-2.5 text-xs text-zinc-200 transition cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5" />
              Already syncing on another device?
            </button>
          </div>

          {linkOpen && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3">
              <div className="space-y-1">
                <div className="text-xs font-medium text-zinc-100">
                  Link using your Recovery Key or pairing link
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Paste the Recovery Key (or pairing link) from your other device, or from
                  sister app <span className="text-zinc-200 font-medium">MyMori</span>. Both
                  apps share one key format while keeping separate encrypted vaults.
                </p>
              </div>

              <form onSubmit={handleCheckExistingKey} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={linkInput}
                  onChange={(e) => {
                    setLinkInput(e.target.value);
                    setLinkPreview(null);
                  }}
                  placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXXXX"
                  autoComplete="off"
                  spellCheck={false}
                  className="mirror-input flex-1 rounded-xl px-3.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-500"
                />
                <button
                  type="submit"
                  disabled={!linkInput.trim() || linkBusy}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.06] hover:bg-white/[0.11] px-4 py-2 text-xs font-medium text-zinc-100 transition cursor-pointer disabled:opacity-45 shrink-0"
                >
                  {linkBusy ? "Checking..." : "Check key"}
                </button>
              </form>

              {linkPreview && (
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-3.5 space-y-2.5 text-xs">
                  <div className="font-medium text-emerald-200">
                    {linkPreview.exists
                      ? "Found your encrypted sync vault"
                      : "Key looks valid - ready to pair"}
                  </div>
                  {linkPreview.counts && (
                    <div className="text-zinc-300 leading-relaxed">
                      {linkPreview.counts.checkIns} check-in(s) ·{" "}
                      {linkPreview.counts.assessments} reflection(s) ·{" "}
                      {linkPreview.counts.wins} small win(s) ·{" "}
                      {linkPreview.counts.epiphanies} epiphany(ies) ·{" "}
                      {linkPreview.counts.patterns} pattern(s) ·{" "}
                      {linkPreview.counts.connections} connection(s) ·{" "}
                      {linkPreview.counts.bookmarks} bookmark(s)
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleConfirmLink}
                      disabled={linkBusy}
                      className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                    >
                      {linkBusy ? "Linking & syncing..." : "Link & sync safely"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkPreview(null)}
                      className="rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ACTIVE STATE */
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Pair Phone via QR */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-100">
                <Smartphone className="h-4 w-4 text-emerald-300" />
                Pair your phone in one scan
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Open your phone&apos;s regular camera, point it at this code, and tap the link.
                The key stays inside your phone and never touches our server.
              </p>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="flex h-[168px] w-[168px] shrink-0 items-center justify-center rounded-2xl bg-[#f6f2eb] p-2.5 shadow-inner border border-black/10">
                  {qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrDataUrl}
                      alt="Private sync QR code"
                      className="h-full w-full rounded-lg"
                    />
                  ) : (
                    <div className="h-full w-full rounded-lg mirror-shimmer" />
                  )}
                </div>

                <div className="flex-1 space-y-2.5 w-full">
                  <button
                    type="button"
                    onClick={handleCopyPairingLink}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-3.5 py-2 text-xs font-medium text-zinc-100 transition cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Copied private link
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy pairing link
                      </>
                    )}
                  </button>

                  {canNativeShare && (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3.5 py-2 text-xs text-zinc-300 transition cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Send link to myself
                    </button>
                  )}

                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    Keep this QR and link private - anyone with it can unlock your sync vault.
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Recovery Key & Save to Passwords */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 sm:p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-100">
                  <KeyRound className="h-4 w-4 text-amber-200" />
                  Your Recovery Key
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Because we never store your key, saving it to Apple Passwords or Google
                  Password Manager keeps you covered if you ever lose a device.
                </p>

                {/* Password-manager-friendly form so iCloud Keychain / Chrome offer to save */}
                <form onSubmit={handleSaveToPasswords} className="space-y-2.5">
                  <input
                    type="text"
                    name="username"
                    autoComplete="username"
                    value="LoveMyself Private Sync"
                    readOnly
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                  <div className="relative">
                    <input
                      type={showKey ? "text" : "password"}
                      name="password"
                      autoComplete="current-password"
                      value={syncState.syncKey || ""}
                      readOnly
                      aria-label="Private Sync Recovery Key"
                      className="mirror-input w-full rounded-xl pl-3.5 pr-10 py-2.5 font-mono text-xs text-zinc-100 tracking-wide select-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? "Hide recovery key" : "Show recovery key"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer p-1"
                    >
                      {showKey ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyKey}
                      className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer"
                    >
                      {copiedKey ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          Copied key
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy key
                        </>
                      )}
                    </button>

                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-3.5 py-2 text-xs text-zinc-200 transition cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Save to Passwords
                    </button>
                  </div>

                  {savedToPasswordsHint && (
                    <p className="text-[11px] text-emerald-300/90 leading-relaxed">
                      If your browser offers to save this password, tap Save - or paste the
                      copied key into Apple Passwords, 1Password, or a locked note.
                    </p>
                  )}
                </form>
              </div>

              <div className="text-[11px] text-zinc-500 pt-2 border-t border-[var(--border-subtle)]">
                Syncs check-ins, reflections, wins, epiphanies, patterns, practice, connections,
                bookmarks, and Mind Canvas automatically.
              </div>
            </div>
          </div>

          {/* Sister App Linking Card (MyMori) */}
          {syncState.syncKey && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.05] p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                  Link sister app: MyMori
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Reuse this same Recovery Key in MyMori. Each app derives its own isolated
                  encryption key, so one key safely unlocks both.
                </p>
              </div>
              <a
                href={buildMymoriPairingUrl(syncState.syncKey)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => sfx.tick(560)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2 text-xs font-medium text-zinc-100 transition"
              >
                Pair in MyMori
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {/* Quiet Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={busy || syncState.status === "syncing"}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-4 py-1.5 text-xs text-zinc-200 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  busy || syncState.status === "syncing" ? "animate-spin" : ""
                }`}
              />
              Sync now
            </button>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {!confirmUnlink ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmUnlink(true);
                    setConfirmDeleteCloud(false);
                  }}
                  className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Unlink this device
                </button>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] px-3 py-1 text-[11px]">
                  <span className="text-zinc-300">Stop syncing here?</span>
                  <button
                    type="button"
                    onClick={handleUnlink}
                    className="font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                  >
                    Yes, unlink
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUnlink(false)}
                    className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                </span>
              )}

              {!confirmDeleteCloud ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteCloud(true);
                    setConfirmUnlink(false);
                  }}
                  className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-rose-300 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete cloud copy
                </button>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/30 bg-rose-500/10 px-3 py-1 text-[11px]">
                  <span className="text-rose-200">Erase encrypted cloud copy?</span>
                  <button
                    type="button"
                    onClick={handleDeleteCloud}
                    disabled={busy}
                    className="font-medium text-rose-200 hover:text-white cursor-pointer"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCloud(false)}
                    className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
