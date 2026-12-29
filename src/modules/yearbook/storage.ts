"use client";

import type { StorySlide } from "@/lib/reviewStory";
import { isWebMode } from "@/lib/runtime";
import { safeSetLocalStorage } from "@/lib/storageHealth";
import { emitLocalMutation } from "@/lib/syncEvents";
import { YEARBOOK_CHAPTERS, YEARBOOK_PROMPT_MAP } from "./prompts";
import type {
  YearbookCover,
  YearbookEntry,
  YearbookStore,
} from "./types";

const YEARBOOK_STORAGE_KEY = "lovemyself_yearbook_v1";

export function createEmptyCover(): YearbookCover {
  return {
    themeWord: "",
    oneLineTitle: "",
    favoriteMemory: "",
    leavingBehind: "",
    carryingForward: "",
    favorites: {
      bookOrRead: "",
      songOrAlbum: "",
      showOrFilm: "",
      smallJoy: "",
    },
  };
}

export function createEmptyYearbookEntry(year: number): YearbookEntry {
  const now = new Date().toISOString();
  return {
    year,
    cover: createEmptyCover(),
    answers: {},
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeEntry(raw: Partial<YearbookEntry>, fallbackYear: number): YearbookEntry {
  const now = new Date().toISOString();
  const year = Number.isFinite(Number(raw.year)) ? Math.floor(Number(raw.year)) : fallbackYear;
  const coverRaw = raw.cover || createEmptyCover();
  const favRaw = coverRaw.favorites || createEmptyCover().favorites;
  const answers: YearbookEntry["answers"] = {};
  if (raw.answers && typeof raw.answers === "object") {
    for (const [k, v] of Object.entries(raw.answers)) {
      if (v && typeof v.text === "string") {
        answers[k] = {
          text: v.text,
          updatedAt: typeof v.updatedAt === "string" ? v.updatedAt : now,
        };
      }
    }
  }
  return {
    year,
    cover: {
      themeWord: typeof coverRaw.themeWord === "string" ? coverRaw.themeWord : "",
      oneLineTitle: typeof coverRaw.oneLineTitle === "string" ? coverRaw.oneLineTitle : "",
      favoriteMemory: typeof coverRaw.favoriteMemory === "string" ? coverRaw.favoriteMemory : "",
      leavingBehind: typeof coverRaw.leavingBehind === "string" ? coverRaw.leavingBehind : "",
      carryingForward: typeof coverRaw.carryingForward === "string" ? coverRaw.carryingForward : "",
      favorites: {
        bookOrRead: typeof favRaw.bookOrRead === "string" ? favRaw.bookOrRead : "",
        songOrAlbum: typeof favRaw.songOrAlbum === "string" ? favRaw.songOrAlbum : "",
        showOrFilm: typeof favRaw.showOrFilm === "string" ? favRaw.showOrFilm : "",
        smallJoy: typeof favRaw.smallJoy === "string" ? favRaw.smallJoy : "",
      },
    },
    answers,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
  };
}

export function loadYearbookStore(): YearbookStore {
  if (typeof window === "undefined") {
    return { version: 1, entries: {} };
  }
  try {
    const raw = window.localStorage.getItem(YEARBOOK_STORAGE_KEY);
    if (!raw) return { version: 1, entries: {} };
    const parsed = JSON.parse(raw) as Partial<YearbookStore>;
    const entries: Record<string, YearbookEntry> = {};
    if (parsed && parsed.entries && typeof parsed.entries === "object") {
      for (const [key, value] of Object.entries(parsed.entries)) {
        const y = Number(key);
        if (!Number.isFinite(y) || y < 1950 || y > 2150) continue;
        entries[String(Math.floor(y))] = normalizeEntry(value, Math.floor(y));
      }
    }
    return { version: 1, entries };
  } catch {
    return { version: 1, entries: {} };
  }
}

export function saveYearbookStore(
  store: YearbookStore,
  options?: { silentSync?: boolean }
) {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(store);
  if (window.localStorage.getItem(YEARBOOK_STORAGE_KEY) !== serialized) {
    safeSetLocalStorage(YEARBOOK_STORAGE_KEY, serialized);
  }
  if (!options?.silentSync) {
    emitLocalMutation();
  }
}

export function mergeYearbookStores(
  local: YearbookStore,
  incoming: YearbookStore
): { merged: YearbookStore; changed: boolean } {
  const mergedEntries: Record<string, YearbookEntry> = { ...local.entries };
  let changed = false;

  for (const [yearKey, incRaw] of Object.entries(incoming.entries || {})) {
    const y = Number(yearKey);
    if (!Number.isFinite(y)) continue;
    const inc = normalizeEntry(incRaw, Math.floor(y));
    const curr = mergedEntries[yearKey];

    if (!curr) {
      mergedEntries[yearKey] = inc;
      changed = true;
      continue;
    }

    const mergedAnswers: YearbookEntry["answers"] = { ...curr.answers };
    let answersChanged = false;
    for (const [promptId, incAns] of Object.entries(inc.answers)) {
      const currAns = mergedAnswers[promptId];
      if (!currAns) {
        mergedAnswers[promptId] = incAns;
        answersChanged = true;
      } else if ((incAns.updatedAt || "") > (currAns.updatedAt || "")) {
        mergedAnswers[promptId] = incAns;
        answersChanged = true;
      }
    }

    const incomingNewerCover = (inc.updatedAt || "") > (curr.updatedAt || "");
    const nextCover = incomingNewerCover
      ? {
          themeWord: inc.cover.themeWord || curr.cover.themeWord,
          oneLineTitle: inc.cover.oneLineTitle || curr.cover.oneLineTitle,
          favoriteMemory: inc.cover.favoriteMemory || curr.cover.favoriteMemory,
          leavingBehind: inc.cover.leavingBehind || curr.cover.leavingBehind,
          carryingForward: inc.cover.carryingForward || curr.cover.carryingForward,
          favorites: {
            bookOrRead: inc.cover.favorites.bookOrRead || curr.cover.favorites.bookOrRead,
            songOrAlbum: inc.cover.favorites.songOrAlbum || curr.cover.favorites.songOrAlbum,
            showOrFilm: inc.cover.favorites.showOrFilm || curr.cover.favorites.showOrFilm,
            smallJoy: inc.cover.favorites.smallJoy || curr.cover.favorites.smallJoy,
          },
        }
      : curr.cover;

    if (answersChanged || incomingNewerCover) {
      changed = true;
      mergedEntries[yearKey] = {
        ...curr,
        cover: nextCover,
        answers: mergedAnswers,
        updatedAt:
          (inc.updatedAt || "") > (curr.updatedAt || "") ? inc.updatedAt : curr.updatedAt,
      };
    }
  }

  return {
    merged: { version: 1, entries: mergedEntries },
    changed,
  };
}

/** Sync local Mac SQLite copy when running in local mode, merging seamlessly with localStorage */
export async function hydrateYearbookFromServer(): Promise<YearbookStore> {
  const local = loadYearbookStore();
  if (isWebMode() || typeof window === "undefined") {
    return local;
  }
  try {
    const res = await fetch("/api/yearbook");
    if (!res.ok) return local;
    const data = (await res.json()) as { entries?: Record<string, YearbookEntry> };
    if (!data?.entries) return local;
    const { merged, changed } = mergeYearbookStores(local, {
      version: 1,
      entries: data.entries,
    });
    if (changed) {
      saveYearbookStore(merged, { silentSync: true });
    }
    return merged;
  } catch {
    return local;
  }
}

export async function persistYearbookEntry(entry: YearbookEntry): Promise<void> {
  const store = loadYearbookStore();
  const next: YearbookStore = {
    version: 1,
    entries: {
      ...store.entries,
      [String(entry.year)]: entry,
    },
  };
  saveYearbookStore(next);

  if (!isWebMode() && typeof window !== "undefined") {
    try {
      await fetch("/api/yearbook", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entry }),
      });
    } catch {
      // Offline queue / localStorage keeps the entry safe
    }
  }
}

export function countAnsweredPrompts(entry: YearbookEntry | null | undefined): number {
  if (!entry) return 0;
  return Object.values(entry.answers).filter((a) => a.text.trim().length > 0).length;
}

export function hasCoverContent(cover: YearbookCover): boolean {
  return Boolean(
    cover.themeWord.trim() ||
      cover.oneLineTitle.trim() ||
      cover.favoriteMemory.trim() ||
      cover.leavingBehind.trim() ||
      cover.carryingForward.trim() ||
      cover.favorites.bookOrRead.trim() ||
      cover.favorites.songOrAlbum.trim() ||
      cover.favorites.showOrFilm.trim() ||
      cover.favorites.smallJoy.trim()
  );
}

/** Build calm Story Deck slides from a Yearbook entry so users can replay their year */
export function buildYearbookStorySlides(entry: YearbookEntry): StorySlide[] {
  const slides: StorySlide[] = [];
  const answeredCount = countAnsweredPrompts(entry);

  slides.push({
    id: `yb-cover-${entry.year}`,
    kind: "cover",
    tone: "oat",
    kicker: `${entry.year} Yearbook`,
    weatherLabel: entry.cover.themeWord.trim() || `${entry.year}`,
    headline:
      entry.cover.oneLineTitle.trim() || `A quiet look back at ${entry.year}`,
    subtitle:
      entry.cover.favoriteMemory.trim() ||
      (answeredCount > 0
        ? `${answeredCount} honest reflection${answeredCount === 1 ? "" : "s"} saved in your own words.`
        : "Your annual space to pause, remember, and carry forward what matters."),
    feelingsPreview: [],
  });

  // Add one slide per answered prompt (up to 10 best highlights so the deck feels unhurried)
  let added = 0;
  for (const chapter of YEARBOOK_CHAPTERS) {
    for (const prompt of chapter.prompts) {
      const text = entry.answers[prompt.id]?.text?.trim();
      if (!text) continue;
      if (added >= 10) break;

      if (chapter.id === "plot") {
        slides.push({
          id: `yb-${prompt.id}`,
          kind: "win",
          tone: chapter.tone,
          kicker: chapter.title,
          title: prompt.question,
          note: text,
        });
      } else if (chapter.id === "emotions" || chapter.id === "mindset" || chapter.id === "people") {
        slides.push({
          id: `yb-${prompt.id}`,
          kind: "tender",
          tone: chapter.tone,
          kicker: chapter.title,
          title: prompt.question,
          detail: chapter.subtitle,
          quote: text,
        });
      } else if (chapter.id === "next_chapter") {
        slides.push({
          id: `yb-${prompt.id}`,
          kind: "thread",
          tone: chapter.tone,
          kicker: chapter.title,
          title: prompt.question,
          invitation: text,
        });
      } else {
        slides.push({
          id: `yb-${prompt.id}`,
          kind: "steadying",
          tone: chapter.tone,
          kicker: chapter.title,
          title: prompt.question,
          detail: text,
        });
      }
      added++;
    }
    if (added >= 10) break;
  }

  const favParts: string[] = [];
  if (entry.cover.favorites.bookOrRead.trim()) {
    favParts.push(`Read: ${entry.cover.favorites.bookOrRead.trim()}`);
  }
  if (entry.cover.favorites.songOrAlbum.trim()) {
    favParts.push(`Listened to: ${entry.cover.favorites.songOrAlbum.trim()}`);
  }
  if (entry.cover.favorites.showOrFilm.trim()) {
    favParts.push(`Watched: ${entry.cover.favorites.showOrFilm.trim()}`);
  }
  if (entry.cover.favorites.smallJoy.trim()) {
    favParts.push(`Small joy: ${entry.cover.favorites.smallJoy.trim()}`);
  }

  const closingLines: string[] = [];
  if (entry.cover.leavingBehind.trim()) {
    closingLines.push(`Leaving behind: ${entry.cover.leavingBehind.trim()}`);
  }
  if (entry.cover.carryingForward.trim()) {
    closingLines.push(`Carrying forward: ${entry.cover.carryingForward.trim()}`);
  }

  slides.push({
    id: `yb-closing-${entry.year}`,
    kind: "closing",
    tone: "sage",
    kicker: `Closing ${entry.year}`,
    headline: entry.cover.carryingForward.trim()
      ? `Carrying forward: ${entry.cover.carryingForward.trim()}`
      : `Thank you, ${entry.year}.`,
    subtitle:
      closingLines.length > 0
        ? closingLines.join(" · ")
        : "You can return to these pages anytime next year to see how far you have come.",
    biometricNote: favParts.length > 0 ? favParts.join(" · ") : undefined,
  });

  return slides;
}

/** Generate a clean, printable Markdown keepsake for a single year */
export function exportYearbookMarkdown(entry: YearbookEntry): string {
  const lines: string[] = [];
  const title = entry.cover.oneLineTitle.trim()
    ? `${entry.year} Yearbook - ${entry.cover.oneLineTitle.trim()}`
    : `${entry.year} Yearbook`;

  lines.push(`# ${title}`);
  lines.push("");
  if (entry.cover.themeWord.trim()) {
    lines.push(`**Word / Theme:** ${entry.cover.themeWord.trim()}`);
  }
  if (entry.cover.favoriteMemory.trim()) {
    lines.push(`**Favorite Memory:** ${entry.cover.favoriteMemory.trim()}`);
  }
  if (entry.cover.leavingBehind.trim()) {
    lines.push(`**Leaving Behind:** ${entry.cover.leavingBehind.trim()}`);
  }
  if (entry.cover.carryingForward.trim()) {
    lines.push(`**Carrying Forward:** ${entry.cover.carryingForward.trim()}`);
  }

  const favs = entry.cover.favorites;
  const favLines = [
    favs.bookOrRead.trim() ? `- Book / Read: ${favs.bookOrRead.trim()}` : "",
    favs.songOrAlbum.trim() ? `- Song / Album: ${favs.songOrAlbum.trim()}` : "",
    favs.showOrFilm.trim() ? `- Show / Film: ${favs.showOrFilm.trim()}` : "",
    favs.smallJoy.trim() ? `- Everyday Joy: ${favs.smallJoy.trim()}` : "",
  ].filter(Boolean);

  if (favLines.length > 0) {
    lines.push("");
    lines.push("## Culture & Small Anchors");
    lines.push(...favLines);
  }

  for (const chapter of YEARBOOK_CHAPTERS) {
    const chapterAnswers = chapter.prompts
      .map((p) => ({ prompt: p, text: entry.answers[p.id]?.text?.trim() || "" }))
      .filter((x) => x.text.length > 0);
    if (chapterAnswers.length === 0) continue;

    lines.push("");
    lines.push(`## ${chapter.title}`);
    lines.push(`*${chapter.subtitle}*`);
    lines.push("");
    for (const item of chapterAnswers) {
      lines.push(`### ${item.prompt.question}`);
      lines.push(item.text);
      lines.push("");
    }
  }

  // Include any custom or legacy prompt IDs not in the default list
  for (const [id, ans] of Object.entries(entry.answers)) {
    if (!YEARBOOK_PROMPT_MAP.has(id) && ans.text.trim()) {
      lines.push(`### ${id}`);
      lines.push(ans.text.trim());
      lines.push("");
    }
  }

  return lines.join("\n").trim() + "\n";
}
