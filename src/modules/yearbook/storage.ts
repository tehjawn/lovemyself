"use client";

import type { StorySlide } from "@/lib/reviewStory";
import { isWebMode } from "@/lib/runtime";
import { safeSetLocalStorage } from "@/lib/storageHealth";
import { emitLocalMutation } from "@/lib/syncEvents";
import { YEARBOOK_CHAPTERS, YEARBOOK_CHAPTER_MAP, YEARBOOK_PROMPT_MAP } from "./prompts";
import type {
  YearbookChapterId,
  YearbookCover,
  YearbookEntry,
  YearbookStepId,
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

/** Cover step counts as complete once the user names a Word/Theme OR a Chapter Title */
export function isCoverComplete(cover: YearbookCover): boolean {
  return Boolean(cover.themeWord.trim() || cover.oneLineTitle.trim());
}

/** A chapter counts as complete once all of its Essential prompts have a written reflection */
export function isChapterComplete(
  entry: YearbookEntry | null | undefined,
  chapterId: YearbookChapterId
): boolean {
  if (!entry) return false;
  const chapter = YEARBOOK_CHAPTER_MAP.get(chapterId);
  if (!chapter) return false;
  const essentials = chapter.prompts.filter((p) => p.essential);
  if (essentials.length === 0) return false;
  return essentials.every((p) => (entry.answers[p.id]?.text?.trim().length || 0) > 0);
}

export function countChapterBonusAnswers(
  entry: YearbookEntry | null | undefined,
  chapterId: YearbookChapterId
): number {
  if (!entry) return 0;
  const chapter = YEARBOOK_CHAPTER_MAP.get(chapterId);
  if (!chapter) return 0;
  return chapter.prompts.filter(
    (p) => !p.essential && (entry.answers[p.id]?.text?.trim().length || 0) > 0
  ).length;
}

export interface YearbookCompletionSummary {
  completedChapters: number;
  totalChapters: number;
  coverComplete: boolean;
  completedSteps: number;
  totalSteps: number;
  bonusAnsweredCount: number;
  totalAnsweredCount: number;
  hasStarted: boolean;
  isComplete: boolean;
  nextIncompleteStep: YearbookStepId;
}

export function getYearbookCompletion(
  entry: YearbookEntry | null | undefined
): YearbookCompletionSummary {
  const totalChapters = YEARBOOK_CHAPTERS.length;
  const totalSteps = totalChapters + 1; // 10 chapters + Year Cover
  if (!entry) {
    return {
      completedChapters: 0,
      totalChapters,
      coverComplete: false,
      completedSteps: 0,
      totalSteps,
      bonusAnsweredCount: 0,
      totalAnsweredCount: 0,
      hasStarted: false,
      isComplete: false,
      nextIncompleteStep: YEARBOOK_CHAPTERS[0].id,
    };
  }

  let completedChapters = 0;
  let bonusAnsweredCount = 0;
  let firstIncompleteChapter: YearbookChapterId | null = null;

  for (const ch of YEARBOOK_CHAPTERS) {
    if (isChapterComplete(entry, ch.id)) {
      completedChapters++;
    } else if (!firstIncompleteChapter) {
      firstIncompleteChapter = ch.id;
    }
    bonusAnsweredCount += countChapterBonusAnswers(entry, ch.id);
  }

  const coverComplete = isCoverComplete(entry.cover);
  const completedSteps = completedChapters + (coverComplete ? 1 : 0);
  const totalAnsweredCount = countAnsweredPrompts(entry);
  const hasStarted = totalAnsweredCount > 0 || hasCoverContent(entry.cover);
  const isComplete = completedSteps === totalSteps;
  const nextIncompleteStep: YearbookStepId =
    firstIncompleteChapter ?? (coverComplete ? YEARBOOK_CHAPTERS[0].id : "cover");

  return {
    completedChapters,
    totalChapters,
    coverComplete,
    completedSteps,
    totalSteps,
    bonusAnsweredCount,
    totalAnsweredCount,
    hasStarted,
    isComplete,
    nextIncompleteStep,
  };
}

/** Build calm, clearly labeled Story Deck slides from a Yearbook entry */
export function buildYearbookStorySlides(entry: YearbookEntry): StorySlide[] {
  const slides: StorySlide[] = [];
  const comp = getYearbookCompletion(entry);
  const answeredCount = comp.totalAnsweredCount;
  const themeWord = entry.cover.themeWord.trim();
  const title = entry.cover.oneLineTitle.trim();
  const favoriteMemory = entry.cover.favoriteMemory.trim();

  const metaParts: string[] = [];
  if (comp.completedChapters > 0) {
    metaParts.push(
      `${comp.completedChapters} chapter${comp.completedChapters === 1 ? "" : "s"}`
    );
  }
  if (answeredCount > 0) {
    metaParts.push(
      `${answeredCount} reflection${answeredCount === 1 ? "" : "s"}`
    );
  }

  // 1. Clean editorial cover slide (Theme Word + Year + Title + quiet count)
  slides.push({
    id: `yb-cover-${entry.year}`,
    kind: "yearbook_cover",
    tone: "oat",
    year: entry.year,
    kicker: `${entry.year} Yearbook`,
    themeWord: themeWord || undefined,
    headline: title || `A quiet look back at ${entry.year}`,
    metaLine:
      metaParts.length > 0
        ? metaParts.join(" · ")
        : "Your annual space to pause, remember, and carry forward what matters.",
  });

  // 2. Dedicated Favorite Memory spotlight slide (so it never reads like an unlabeled subtitle)
  if (favoriteMemory) {
    slides.push({
      id: `yb-memory-${entry.year}`,
      kind: "yearbook_memory",
      tone: "oat",
      kicker: "Favorite Memory",
      memory: favoriteMemory,
      caption: `A moment from ${entry.year} worth keeping`,
    });
  }

  // 3. Chapter reflections in natural Chapter 01 -> 10 narrative order.
  // Always include every answered Essential prompt; weave in up to 1 bonus per chapter
  // (up to 4 bonus slides total) so the story flows chronologically without dragging.
  const MAX_BONUS_IN_STORY = 4;
  let bonusAdded = 0;

  YEARBOOK_CHAPTERS.forEach((chapter, idx) => {
    const chapterNumber = idx + 1;
    const essentialPrompt = chapter.prompts.find((p) => p.essential);
    const essentialText = essentialPrompt
      ? entry.answers[essentialPrompt.id]?.text?.trim() || ""
      : "";

    if (essentialPrompt && essentialText) {
      slides.push({
        id: `yb-${essentialPrompt.id}`,
        kind: "yearbook_reflection",
        tone: chapter.tone,
        chapterNumber,
        chapterTitle: chapter.title,
        chapterSubtitle: chapter.subtitle,
        isBonus: false,
        question: essentialPrompt.question,
        answer: essentialText,
      });
    }

    // Include up to 1 answered bonus prompt in-place under its own chapter
    // (or the first answered bonus if the chapter's essential was skipped)
    const firstAnsweredBonus = chapter.prompts.find(
      (p) => !p.essential && (entry.answers[p.id]?.text?.trim().length || 0) > 0
    );
    if (
      firstAnsweredBonus &&
      (!essentialText || bonusAdded < MAX_BONUS_IN_STORY)
    ) {
      const bonusText = entry.answers[firstAnsweredBonus.id]?.text?.trim() || "";
      if (bonusText) {
        slides.push({
          id: `yb-${firstAnsweredBonus.id}`,
          kind: "yearbook_reflection",
          tone: chapter.tone,
          chapterNumber,
          chapterTitle: chapter.title,
          chapterSubtitle: chapter.subtitle,
          isBonus: true,
          question: firstAnsweredBonus.question,
          answer: bonusText,
        });
        if (essentialText) bonusAdded++;
      }
    }
  });

  // 4. Dedicated Culture & Small Anchors slide (cleanly labeled, never paired with a HeartPulse icon)
  const anchorItems: { label: string; value: string }[] = [];
  if (entry.cover.favorites.bookOrRead.trim()) {
    anchorItems.push({
      label: "Book / Read",
      value: entry.cover.favorites.bookOrRead.trim(),
    });
  }
  if (entry.cover.favorites.songOrAlbum.trim()) {
    anchorItems.push({
      label: "Song / Album",
      value: entry.cover.favorites.songOrAlbum.trim(),
    });
  }
  if (entry.cover.favorites.showOrFilm.trim()) {
    anchorItems.push({
      label: "Show / Film",
      value: entry.cover.favorites.showOrFilm.trim(),
    });
  }
  if (entry.cover.favorites.smallJoy.trim()) {
    anchorItems.push({
      label: "Small Joy",
      value: entry.cover.favorites.smallJoy.trim(),
    });
  }

  if (anchorItems.length > 0) {
    slides.push({
      id: `yb-anchors-${entry.year}`,
      kind: "yearbook_anchors",
      tone: "slate",
      kicker: "Culture & Small Anchors",
      headline: `What kept you company in ${entry.year}`,
      items: anchorItems,
    });
  }

  // 5. Dedicated Closing slide with clearly separated Leaving Behind & Carrying Forward cards
  const leavingBehind = entry.cover.leavingBehind.trim();
  const carryingForward = entry.cover.carryingForward.trim();

  slides.push({
    id: `yb-closing-${entry.year}`,
    kind: "yearbook_closing",
    tone: "sage",
    kicker: `Closing ${entry.year}`,
    headline: `Thank you, ${entry.year}.`,
    leavingBehind: leavingBehind || undefined,
    carryingForward: carryingForward || undefined,
    subtitle:
      !leavingBehind && !carryingForward
        ? "You can return to these pages anytime next year to see how far you have come."
        : undefined,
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

  for (const [id, ans] of Object.entries(entry.answers)) {
    if (!YEARBOOK_PROMPT_MAP.has(id) && ans.text.trim()) {
      lines.push(`### ${id}`);
      lines.push(ans.text.trim());
      lines.push("");
    }
  }

  return lines.join("\n").trim() + "\n";
}
