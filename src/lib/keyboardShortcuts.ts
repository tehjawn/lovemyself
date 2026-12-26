"use client";

import { useEffect, useState } from "react";
import type React from "react";

/**
 * Returns true when the user presses Cmd+Enter (macOS), Ctrl+Enter (Windows/Linux),
 * or Alt/Option+Enter to submit a message, note, reflection, or form.
 * Always ignores IME composition (e.g. CJK / accent dead-keys) and Shift+Enter.
 */
export function isModEnter(
  e: React.KeyboardEvent<HTMLElement> | KeyboardEvent
): boolean {
  if (e.key !== "Enter") return false;
  const native = "nativeEvent" in e ? e.nativeEvent : e;
  if (native.isComposing || (native as KeyboardEvent & { keyCode?: number }).keyCode === 229) {
    return false;
  }
  if (e.shiftKey) return false;
  return e.metaKey || e.ctrlKey || e.altKey;
}

/**
 * Returns true for conversational chat inputs (Talk / Couples Talk) where plain Enter
 * OR Cmd/Ctrl/Alt+Enter submits, while Shift+Enter inserts a newline.
 */
export function isChatSubmitKey(
  e: React.KeyboardEvent<HTMLElement> | KeyboardEvent
): boolean {
  if (e.key !== "Enter") return false;
  const native = "nativeEvent" in e ? e.nativeEvent : e;
  if (native.isComposing || (native as KeyboardEvent & { keyCode?: number }).keyCode === 229) {
    return false;
  }
  return !e.shiftKey;
}

/**
 * Triggers native form submission (`requestSubmit()`) on Cmd/Ctrl/Alt+Enter from
 * any textarea or input inside a `<form>`.
 */
export function handleFormModEnter(
  e: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement | HTMLFormElement>
): boolean {
  if (!isModEnter(e)) return false;
  e.preventDefault();
  const target = e.currentTarget;
  const form =
    target instanceof HTMLFormElement
      ? target
      : "form" in target
        ? target.form
        : null;
  if (form) {
    form.requestSubmit();
    return true;
  }
  return false;
}

/**
 * Invokes an explicit callback on Cmd/Ctrl/Alt+Enter for standalone textareas
 * or composers that do not live inside a `<form>`.
 */
export function handleActionModEnter(
  e: React.KeyboardEvent<HTMLElement>,
  action: () => void,
  canSubmit = true
): boolean {
  if (!isModEnter(e)) return false;
  e.preventDefault();
  if (canSubmit) action();
  return true;
}

/**
 * Platform-aware short label ("⌘↵" on Apple devices, "Ctrl+↵" elsewhere)
 * with SSR-safe default so there is never a hydration mismatch.
 */
export function useSubmitShortcutLabel(): string {
  const [label, setLabel] = useState("⌘↵");
  useEffect(() => {
    if (
      typeof navigator !== "undefined" &&
      !/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
    ) {
      setLabel("Ctrl+↵");
    }
  }, []);
  return label;
}
