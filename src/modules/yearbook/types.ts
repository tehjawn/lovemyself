export type YearbookChapterId =
  | "plot"
  | "identity"
  | "emotions"
  | "mindset"
  | "boundaries"
  | "wellness"
  | "rhythm"
  | "people"
  | "work_values"
  | "next_chapter";

export type YearbookStepId = YearbookChapterId | "cover";

export type YearbookWhisperSource =
  | "wins"
  | "feelings"
  | "patterns"
  | "epiphanies"
  | "people"
  | "none";

export interface YearbookPrompt {
  id: string;
  chapterId: YearbookChapterId;
  question: string;
  hint?: string;
  /** Required to mark this chapter complete toward unlocking the year's Story */
  essential: boolean;
}

export interface YearbookChapter {
  id: YearbookChapterId;
  title: string;
  subtitle: string;
  tone: "sage" | "oat" | "clay" | "slate";
  whisperSource: YearbookWhisperSource;
  whisperTitle: string;
  prompts: YearbookPrompt[];
}

export interface YearbookFavorites {
  bookOrRead: string;
  songOrAlbum: string;
  showOrFilm: string;
  smallJoy: string;
}

export interface YearbookCover {
  themeWord: string;
  oneLineTitle: string;
  favoriteMemory: string;
  leavingBehind: string;
  carryingForward: string;
  favorites: YearbookFavorites;
}

export interface YearbookAnswer {
  text: string;
  updatedAt: string;
}

export interface YearbookEntry {
  year: number;
  cover: YearbookCover;
  answers: Record<string, YearbookAnswer>;
  createdAt: string;
  updatedAt: string;
}

export interface YearbookStore {
  version: 1;
  entries: Record<string, YearbookEntry>;
}
