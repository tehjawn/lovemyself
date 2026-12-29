"use client";

export type WorkspaceDepth = "simple" | "full";

export interface WorkspacePrefs {
  /** Simple mode shows 3 calm tabs (Today, Practice, Notes); Full reveals Journey & Connections */
  depth: WorkspaceDepth;
  /** Numerical Maturity % and Emotional Age scores are opt-in so vulnerable users never feel graded */
  showScores: boolean;
  /** LoveOurselves couples switcher is opt-in so solo or post-breakup users aren't prompted with it */
  showCouplesSpace: boolean;
}

const PREFS_KEY = "lovemyself_workspace_prefs_v1";
const CHANGE_EVENT = "lovemyself:workspace-prefs";

export const DEFAULT_WORKSPACE_PREFS: WorkspacePrefs = {
  depth: "simple",
  showScores: false,
  showCouplesSpace: false,
};

export function getWorkspacePrefs(): WorkspacePrefs {
  if (typeof window === "undefined") return DEFAULT_WORKSPACE_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_WORKSPACE_PREFS;
    const parsed = JSON.parse(raw) as Partial<WorkspacePrefs>;
    return {
      depth: parsed.depth === "full" ? "full" : "simple",
      showScores: Boolean(parsed.showScores),
      showCouplesSpace: Boolean(parsed.showCouplesSpace),
    };
  } catch {
    return DEFAULT_WORKSPACE_PREFS;
  }
}

export function updateWorkspacePrefs(
  patch: Partial<WorkspacePrefs>
): WorkspacePrefs {
  const next = { ...getWorkspacePrefs(), ...patch };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function subscribeWorkspacePrefs(
  cb: (prefs: WorkspacePrefs) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb(getWorkspacePrefs());
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

/** Optional mobile/web Talk connection config (LAN/Tailscale Mac Ollama or zero-retention BYOK) */
export interface MobileTalkConfig {
  mode: "guided" | "lan_ollama" | "byok_openai";
  /** e.g. https://my-mac.tailnet.ts.net or http://192.168.1.50:11434 */
  lanUrl: string;
  /** Model name when connecting directly to native Ollama (e.g. qwen2.5:14b) */
  lanModel: string;
  /** Optional OpenAI-compatible base URL (defaults to https://api.openai.com/v1) */
  byokBaseUrl: string;
  /** Stored strictly in local device storage, never sent to LoveMyself servers */
  byokApiKey: string;
  byokModel: string;
}

const TALK_CFG_KEY = "lovemyself_mobile_talk_cfg_v1";

export const DEFAULT_MOBILE_TALK_CONFIG: MobileTalkConfig = {
  mode: "guided",
  lanUrl: "",
  lanModel: "qwen2.5:14b",
  byokBaseUrl: "https://api.openai.com/v1",
  byokApiKey: "",
  byokModel: "gpt-4o-mini",
};

export function getMobileTalkConfig(): MobileTalkConfig {
  if (typeof window === "undefined") return DEFAULT_MOBILE_TALK_CONFIG;
  try {
    const raw = window.localStorage.getItem(TALK_CFG_KEY);
    if (!raw) return DEFAULT_MOBILE_TALK_CONFIG;
    const p = JSON.parse(raw) as Partial<MobileTalkConfig>;
    return {
      mode:
        p.mode === "lan_ollama" || p.mode === "byok_openai"
          ? p.mode
          : "guided",
      lanUrl: typeof p.lanUrl === "string" ? p.lanUrl : "",
      lanModel:
        typeof p.lanModel === "string" && p.lanModel.trim()
          ? p.lanModel
          : "qwen2.5:14b",
      byokBaseUrl:
        typeof p.byokBaseUrl === "string" && p.byokBaseUrl.trim()
          ? p.byokBaseUrl
          : "https://api.openai.com/v1",
      byokApiKey: typeof p.byokApiKey === "string" ? p.byokApiKey : "",
      byokModel:
        typeof p.byokModel === "string" && p.byokModel.trim()
          ? p.byokModel
          : "gpt-4o-mini",
    };
  } catch {
    return DEFAULT_MOBILE_TALK_CONFIG;
  }
}

export function saveMobileTalkConfig(
  patch: Partial<MobileTalkConfig>
): MobileTalkConfig {
  const next = { ...getMobileTalkConfig(), ...patch };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(TALK_CFG_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}
