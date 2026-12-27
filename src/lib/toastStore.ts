"use client";

export type CalmToastTone = "sage" | "calm" | "amber";

export interface CalmToastLink {
  label: string;
  href?: string;
  onNavigate?: () => void;
}

export interface CalmToastUndo {
  label?: string;
  onUndo: () => void | Promise<void>;
}

export interface CalmToastItem {
  id: string;
  message: string;
  tone: CalmToastTone;
  durationMs: number;
  link?: CalmToastLink;
  undo?: CalmToastUndo;
}

export interface ShowCalmToastOptions {
  message: string;
  tone?: CalmToastTone;
  durationMs?: number;
  link?: CalmToastLink;
  undo?: CalmToastUndo;
}

type Listener = (toast: CalmToastItem | null) => void;

let currentToast: CalmToastItem | null = null;
const listeners = new Set<Listener>();
let seq = 0;

function emit() {
  for (const fn of listeners) {
    fn(currentToast);
  }
}

export function showCalmToast(options: ShowCalmToastOptions): string {
  seq += 1;
  const id = `toast-${Date.now()}-${seq}`;
  currentToast = {
    id,
    message: options.message,
    tone: options.tone ?? "sage",
    durationMs: options.durationMs ?? 5600,
    link: options.link,
    undo: options.undo,
  };
  emit();
  return id;
}

export function dismissCalmToast(id?: string) {
  if (!currentToast) return;
  if (id && currentToast.id !== id) return;
  currentToast = null;
  emit();
}

export function subscribeCalmToast(fn: Listener): () => void {
  listeners.add(fn);
  fn(currentToast);
  return () => {
    listeners.delete(fn);
  };
}
