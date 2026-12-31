"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { getPersonalNames } from "@/lib/appSpace";
import {
  AUTO_LOCK_OPTIONS,
  cancelEmergencyUnlock,
  disableBiometricPasskey,
  getPrivacyLockConfig,
  isBiometricPasskeyAvailable,
  lockSessionNow,
  registerBiometricPasskey,
  removePrivacyLock,
  setupPrivacyCode,
  subscribePrivacyLock,
  updateAutoLockMinutes,
  verifyBiometricPasskey,
  verifyPrivacyCode,
  type AutoLockMinutes,
  type PrivacyLockConfig,
} from "@/lib/privacyLock";
import { sfx } from "@/lib/sfx";

export function PrivacyLockCard() {
  const [config, setConfig] = useState<PrivacyLockConfig | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);

  // Setup / Change code flow
  const [mode, setMode] = useState<"idle" | "setup" | "remove">("idle");
  const [codeLength, setCodeLength] = useState<4 | 6>(4);
  const [code1, setCode1] = useState("");
  const [code2, setCode2] = useState("");
  const [confirmCode, setConfirmCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      const cfg = getPrivacyLockConfig();
      setConfig(cfg);
      if (cfg?.enabled) setExpanded(true);
    };
    sync();
    void isBiometricPasskeyAvailable().then(setBiometricSupported);

    if (typeof window !== "undefined" && window.location.hash === "#privacy-lock") {
      setExpanded(true);
    }

    return subscribePrivacyLock(sync);
  }, []);

  const resetForm = () => {
    setMode("idle");
    setCode1("");
    setCode2("");
    setConfirmCode("");
    setErrorMsg(null);
  };

  const handleSaveCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const d1 = code1.replace(/\D/g, "");
    const d2 = code2.replace(/\D/g, "");
    if (d1.length !== codeLength) {
      setErrorMsg(`Please enter a ${codeLength}-digit code.`);
      return;
    }
    if (d1 !== d2) {
      setErrorMsg("Those two codes didn't match - try typing both again.");
      return;
    }

    setBusy(true);
    try {
      await setupPrivacyCode(d1);
      sfx.chime();
      resetForm();
      setStatusMsg("Privacy code saved privately on this device.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save privacy code.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBiometric = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!config) return;
    if (config.biometricEnabled) {
      disableBiometricPasskey();
      sfx.tick(460);
      setStatusMsg("Touch ID / Face ID unlock turned off.");
      return;
    }
    setBusy(true);
    try {
      const { myName } = getPersonalNames();
      await registerBiometricPasskey(myName ? `${myName}'s LoveMyself` : undefined);
      sfx.chime();
      setStatusMsg("Touch ID / Face ID passkey linked to this device.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not enable biometric passkey."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveLock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await verifyPrivacyCode(confirmCode);
      if (!res.ok) {
        setErrorMsg("Enter your current privacy code to turn off the lock.");
        return;
      }
      removePrivacyLock();
      sfx.tick(440);
      resetForm();
      setStatusMsg("Privacy lock removed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveWithBiometric = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const ok = await verifyBiometricPasskey();
      if (ok) {
        removePrivacyLock();
        sfx.tick(440);
        resetForm();
        setStatusMsg("Privacy lock removed.");
      }
    } catch {
      setErrorMsg("Biometric check cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const enabled = Boolean(config?.enabled);

  return (
    <section
      id="privacy-lock"
      className="mirror-card rounded-3xl p-6 space-y-4 scroll-mt-10"
    >
      {/* Quiet Collapsible Header (subdued when off so Settings stays calm) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            setExpanded((v) => !v);
            sfx.tick(500);
          }}
          aria-expanded={expanded}
          className="flex items-center gap-3 text-left cursor-pointer group"
        >
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-2xl shrink-0 transition ${
              enabled
                ? "bg-emerald-500/14 text-emerald-300"
                : "bg-white/[0.04] text-zinc-400 group-hover:text-zinc-200"
            }`}
          >
            {enabled ? <ShieldCheck className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif-soft text-lg text-zinc-100">Privacy Lock</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  enabled
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-white/[0.04] text-zinc-500"
                }`}
              >
                {enabled
                  ? `${config?.codeLength}-digit code${config?.biometricEnabled ? " · Touch ID" : ""}`
                  : "Optional · Off"}
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              {enabled
                ? "Casual screen lock on this device with a 24-hour emergency unlock safeguard."
                : "Optionally add a casual 4-digit screen lock or Touch ID / Face ID passkey."}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {enabled && (
            <button
              type="button"
              onClick={() => {
                sfx.tick(460);
                lockSessionNow();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.08] px-3.5 py-1.5 text-xs text-zinc-200 transition cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock now
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setExpanded((v) => !v);
              sfx.tick(500);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
          >
            {expanded ? (
              <>
                Hide <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                {enabled ? "Manage" : "Set up"} <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden -mx-1 px-1 pb-1"
          >
            <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
              {statusMsg && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 border border-emerald-400/25 px-3 py-1 text-xs text-emerald-200">
                  <Check className="h-3.5 w-3.5" />
                  {statusMsg}
                </div>
              )}

              {errorMsg && (
                <div className="rounded-2xl border border-rose-400/25 bg-rose-500/[0.08] px-4 py-2.5 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* Active Lock Controls */}
              {enabled && mode === "idle" && (
                <div className="space-y-4">
                  {config?.emergencyUnlockAt && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-amber-500/[0.08] px-4 py-3 text-xs text-amber-100">
                      <span className="inline-flex items-center gap-2">
                        <Clock className="h-4 w-4 text-amber-300" />
                        An emergency 24-hour unlock timer was active - you can cancel it now.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          cancelEmergencyUnlock();
                          sfx.tick(520);
                        }}
                        className="rounded-full border border-amber-300/35 px-3 py-1 text-[11px] hover:bg-amber-400/10 transition cursor-pointer"
                      >
                        Cancel timer
                      </button>
                    </div>
                  )}

                  {/* Auto-lock timing */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3">
                    <div>
                      <div className="text-xs font-medium text-zinc-100">Auto-lock when away</div>
                      <div className="text-[11px] text-zinc-400">
                        Quietly locks after the window is hidden or idle. Shortcut: Cmd+Shift+L.
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5 text-xs">
                      {AUTO_LOCK_OPTIONS.map((opt) => {
                        const active = config?.autoLockMinutes === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              updateAutoLockMinutes(opt.value as AutoLockMinutes);
                              sfx.tick(520);
                            }}
                            className={`rounded-full px-3 py-1 text-[11px] transition cursor-pointer ${
                              active
                                ? "bg-zinc-100 text-zinc-950 font-medium"
                                : "text-zinc-400 hover:text-zinc-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Biometric Passkey Toggle (Touch ID / Face ID) */}
                  {biometricSupported && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Fingerprint className="h-4.5 w-4.5 text-emerald-300 shrink-0" />
                        <div>
                          <div className="text-xs font-medium text-zinc-100">
                            Touch ID / Face ID passkey
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            Fast biometric unlock paired with your privacy code fallback.
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleBiometric()}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                          config?.biometricEnabled
                            ? "border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/20"
                            : "bg-zinc-100 text-zinc-950 hover:bg-white"
                        }`}
                      >
                        {config?.biometricEnabled ? "Enabled" : "Enable Touch ID"}
                      </button>
                    </div>
                  )}

                  {/* Reassurance + Secondary Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-zinc-500">
                      Hashed locally with PBKDF2-SHA256 · Emergency 24h unlock built in.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCodeLength(config?.codeLength ?? 4);
                          setMode("setup");
                          setStatusMsg(null);
                          setErrorMsg(null);
                          sfx.tick(500);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.06] transition cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Change code
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMode("remove");
                          setStatusMsg(null);
                          setErrorMsg(null);
                          sfx.tick(460);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 px-3.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Turn off
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Setup Prompt when Off */}
              {!enabled && mode === "idle" && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                      <div className="font-medium text-zinc-200">4 or 6-digit code</div>
                      <div className="text-[11px] text-zinc-500">
                        Salted PBKDF2 hash stored only on your device.
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                      <div className="font-medium text-zinc-200">Touch ID / Face ID</div>
                      <div className="text-[11px] text-zinc-500">
                        Optional hardware passkey unlock after setting your code.
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                      <div className="font-medium text-zinc-200">24-hour recovery</div>
                      <div className="text-[11px] text-zinc-500">
                        Forgot your code? Start a 24h safety timer with zero data loss.
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMode("setup");
                      setStatusMsg(null);
                      setErrorMsg(null);
                      sfx.tick(540);
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Set up privacy code
                  </button>
                </div>
              )}

              {/* Create / Change Passcode Form */}
              {mode === "setup" && (
                <form onSubmit={handleSaveCode} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-200">
                      {enabled ? "Choose a new privacy code" : "Create your privacy code"}
                    </span>
                    <div className="inline-flex rounded-full border border-[var(--border-subtle)] p-0.5 text-[11px]">
                      {([4, 6] as const).map((len) => (
                        <button
                          key={len}
                          type="button"
                          onClick={() => {
                            setCodeLength(len);
                            setCode1("");
                            setCode2("");
                            sfx.tick(500);
                          }}
                          className={`rounded-full px-3 py-1 transition cursor-pointer ${
                            codeLength === len
                              ? "bg-zinc-100 text-zinc-950 font-medium"
                              : "text-zinc-400 hover:text-zinc-100"
                          }`}
                        >
                          {len} digits
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] text-zinc-400">
                        Enter {codeLength} digits
                      </span>
                      <input
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={codeLength}
                        autoComplete="new-password"
                        value={code1}
                        onChange={(e) => setCode1(e.target.value.replace(/\D/g, ""))}
                        placeholder={"•".repeat(codeLength)}
                        className="mirror-input w-full rounded-2xl px-4 py-2.5 text-center font-mono text-base tracking-[0.45em] text-zinc-100 placeholder:text-zinc-600"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] text-zinc-400">Confirm code</span>
                      <input
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={codeLength}
                        autoComplete="new-password"
                        value={code2}
                        onChange={(e) => setCode2(e.target.value.replace(/\D/g, ""))}
                        placeholder={"•".repeat(codeLength)}
                        className="mirror-input w-full rounded-2xl px-4 py-2.5 text-center font-mono text-base tracking-[0.45em] text-zinc-100 placeholder:text-zinc-600"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy || code1.length !== codeLength || code2.length !== codeLength}
                      className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-35"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {busy ? "Securing..." : "Save privacy code"}
                    </button>
                  </div>
                </form>
              )}

              {/* Confirm Removal Form */}
              {mode === "remove" && (
                <form onSubmit={handleRemoveLock} className="space-y-3.5">
                  <p className="text-xs text-zinc-300">
                    Confirm your current privacy code to turn off the lock.
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={config?.codeLength ?? 6}
                      value={confirmCode}
                      onChange={(e) => setConfirmCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="Current code"
                      className="mirror-input rounded-full px-4 py-2 text-center font-mono text-sm tracking-[0.3em] text-zinc-100 w-44"
                    />
                    <button
                      type="submit"
                      disabled={busy || confirmCode.length < 4}
                      className="rounded-full bg-rose-500 text-white hover:bg-rose-400 px-4 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-40"
                    >
                      Turn off lock
                    </button>
                    {config?.biometricEnabled && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemoveWithBiometric()}
                        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 px-3.5 py-2 text-xs text-emerald-200 hover:bg-emerald-500/10 transition cursor-pointer"
                      >
                        <Fingerprint className="h-3.5 w-3.5" />
                        Use Touch ID
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer ml-auto"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <p className="text-[11px] text-zinc-500 leading-relaxed pt-1 border-t border-[var(--border-subtle)]/70">
                Note: On the web, Privacy Lock is a casual screen lock against shoulder-surfing,
                not full-disk encryption of browser storage. Use your device passcode for strong
                physical protection.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
