"use client";

import { YEARBOOK_CHAPTERS } from "./prompts";
import { exportYearbookMarkdown } from "./storage";
import type { YearbookEntry } from "./types";

export type YearbookExportFormat = "pdf" | "docx" | "md";

interface ExportChapterBlock {
  index: number;
  title: string;
  subtitle: string;
  items: {
    question: string;
    answer: string;
    essential: boolean;
  }[];
}

function collectExportBlocks(entry: YearbookEntry): {
  blocks: ExportChapterBlock[];
  hasAnyAnswers: boolean;
} {
  const blocks: ExportChapterBlock[] = [];
  let hasAnyAnswers = false;

  YEARBOOK_CHAPTERS.forEach((chapter, idx) => {
    const answered = chapter.prompts
      .map((p) => ({
        question: p.question,
        answer: entry.answers[p.id]?.text?.trim() || "",
        essential: p.essential,
      }))
      .filter((item) => item.answer.length > 0);

    if (answered.length > 0) {
      hasAnyAnswers = true;
      blocks.push({
        index: idx + 1,
        title: chapter.title,
        subtitle: chapter.subtitle,
        items: answered,
      });
    }
  });

  // If no answers yet, export the 10 Essential chapter prompts as a clean keepsake workbook
  if (!hasAnyAnswers) {
    YEARBOOK_CHAPTERS.forEach((chapter, idx) => {
      const essential = chapter.prompts.find((p) => p.essential) ?? chapter.prompts[0];
      if (!essential) return;
      blocks.push({
        index: idx + 1,
        title: chapter.title,
        subtitle: chapter.subtitle,
        items: [
          {
            question: essential.question,
            answer: "",
            essential: true,
          },
        ],
      });
    });
  }

  return { blocks, hasAnyAnswers };
}

export function getYearbookFilename(year: number, format: YearbookExportFormat): string {
  return `lovemyself-yearbook-${year}.${format}`;
}

export function buildYearbookMarkdownBlob(entry: YearbookEntry): Blob {
  const { blocks, hasAnyAnswers } = collectExportBlocks(entry);
  let md = exportYearbookMarkdown(entry);
  if (!hasAnyAnswers) {
    const lines = [md.trimEnd(), ""];
    for (const block of blocks) {
      lines.push(`## ${String(block.index).padStart(2, "0")}. ${block.title}`);
      lines.push(`*${block.subtitle}*`);
      lines.push("");
      for (const item of block.items) {
        lines.push(`### ${item.question}`);
        lines.push("");
        lines.push("_Write your reflection here..._");
        lines.push("");
      }
    }
    md = lines.join("\n").trim() + "\n";
  }
  return new Blob([md], { type: "text/markdown;charset=utf-8" });
}

/* ============================================================================
 * 1. PURE-JS EDITORIAL VISUAL PDF GENERATOR (PDF 1.4, 0 external dependencies)
 *    Warm cream paper (#FAF7F2), umber ink, sage & oat accents, clean cover
 *    page, wrapped multi-page chapters, running header & page numbers.
 * ========================================================================== */

function toPdfSafeText(input: string): string {
  return input
    .replace(/\u2014|\u2013/g, " - ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u2022|\u00B7/g, "-")
    .replace(/\r\n/g, "\n")
    .replace(/[^\x20-\x7E\n]/g, (ch) => {
      const code = ch.charCodeAt(0);
      // Keep common Latin-1 accented characters supported by WinAnsiEncoding
      if (code >= 0xa0 && code <= 0xff) return ch;
      return "";
    });
}

function escapePdfLiteral(str: string): string {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const code = str.charCodeAt(i);
    if (ch === "\\" || ch === "(" || ch === ")") {
      out += "\\" + ch;
    } else if (code >= 0xa0 && code <= 0xff) {
      out += "\\" + code.toString(8).padStart(3, "0");
    } else {
      out += ch;
    }
  }
  return out;
}

/** AFM-informed character width estimator for PDF Type1 Times / Helvetica in points */
function estimateTextWidth(
  text: string,
  fontSize: number,
  font: "F1" | "F2" | "F3" | "F4" | "F5" = "F1"
): number {
  const isSans = font === "F4" || font === "F5";
  const isBold = font === "F2" || font === "F5";
  const isItalic = font === "F3";
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ("ilI.,;:'!| ".includes(c)) units += isSans ? 0.27 : 0.26;
    else if ("fjt()[]{}".includes(c)) units += isSans ? 0.32 : 0.31;
    else if ("r-".includes(c)) units += isSans ? 0.34 : 0.33;
    else if ("mwMW@#%&".includes(c)) units += isSans ? 0.84 : 0.76;
    else if (c >= "0" && c <= "9") units += isSans ? 0.56 : 0.50;
    else if (c >= "A" && c <= "Z") units += isSans ? 0.68 : 0.63;
    else units += isSans ? 0.52 : 0.45;
  }
  const styleFactor = isBold ? 1.05 : isItalic ? 0.96 : 1.0;
  return units * fontSize * styleFactor;
}

function wrapPdfParagraphs(
  text: string,
  maxWidthPt: number,
  fontSize: number,
  font: "F1" | "F2" | "F3" | "F4" | "F5" = "F1"
): string[] {
  const clean = toPdfSafeText(text).trim();
  if (!clean) return [];
  const paragraphs = clean.split("\n");
  const lines: string[] = [];

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const para = paragraphs[pIdx].trim();
    if (!para) {
      if (lines.length > 0 && lines[lines.length - 1] !== "") {
        lines.push("");
      }
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (estimateTextWidth(candidate, fontSize, font) <= maxWidthPt) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Handle extremely long unbroken tokens cleanly
        if (estimateTextWidth(word, fontSize, font) > maxWidthPt) {
          let chunk = "";
          for (const ch of word) {
            if (estimateTextWidth(chunk + ch, fontSize, font) > maxWidthPt && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
    if (pIdx < paragraphs.length - 1) {
      lines.push("");
    }
  }
  return lines;
}

export function buildYearbookPdfBlob(entry: YearbookEntry): Blob {
  const PAGE_W = 612; // US Letter
  const PAGE_H = 792;
  const MARGIN_X = 62;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const TOP_Y = PAGE_H - 64;
  const BOTTOM_Y = 66;

  // Color palette (RGB 0..1) matching LoveMyself Paper Light editorial aesthetic
  const BG_CREAM = "0.976 0.961 0.937"; // #F9F5EF
  const CARD_SOFT = "0.945 0.922 0.886"; // #F1EBE2
  const CARD_SAGE = "0.925 0.945 0.918"; // #ECF1EA
  const INK_PRIMARY = "0.180 0.153 0.129"; // #2E2721
  const INK_BODY = "0.247 0.216 0.188"; // #3F3730
  const INK_MUTED = "0.478 0.439 0.396"; // #7A7065
  const ACCENT_SAGE = "0.424 0.502 0.392"; // #6C8064
  const BORDER_SAGE = "0.745 0.796 0.725"; // #BECBB9
  const ACCENT_OAT = "0.620 0.514 0.392"; // #9E8364
  const RULE_LINE = "0.867 0.831 0.784"; // #DDD4C8

  // Fonts: F1=Times-Roman, F2=Times-Bold, F3=Times-Italic, F4=Helvetica, F5=Helvetica-Bold
  const pages: string[][] = [];

  const drawText = (
    cmds: string[],
    font: "F1" | "F2" | "F3" | "F4" | "F5",
    size: number,
    x: number,
    y: number,
    rgb: string,
    text: string
  ) => {
    const safe = escapePdfLiteral(toPdfSafeText(text));
    cmds.push(`BT ${rgb} rg /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${safe}) Tj ET`);
  };

  const drawCenteredText = (
    cmds: string[],
    font: "F1" | "F2" | "F3" | "F4" | "F5",
    size: number,
    y: number,
    rgb: string,
    text: string
  ) => {
    const w = estimateTextWidth(toPdfSafeText(text), size, font);
    const x = Math.max(MARGIN_X, (PAGE_W - w) / 2);
    drawText(cmds, font, size, x, y, rgb, text);
  };

  const drawRect = (
    cmds: string[],
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb: string,
    strokeRgb?: string
  ) => {
    if (strokeRgb) {
      cmds.push(
        `${fillRgb} rg ${strokeRgb} RG 0.75 w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B`
      );
    } else {
      cmds.push(
        `${fillRgb} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`
      );
    }
  };

  const drawRule = (cmds: string[], x1: number, x2: number, y: number, rgb = RULE_LINE, width = 0.7) => {
    cmds.push(`${rgb} RG ${width} w ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`);
  };

  const newPage = (withRunningHeader = true): string[] => {
    const cmds: string[] = [];
    // Warm cream linen background across full page
    drawRect(cmds, 0, 0, PAGE_W, PAGE_H, BG_CREAM);
    if (withRunningHeader) {
      drawText(cmds, "F4", 8.5, MARGIN_X, PAGE_H - 36, INK_MUTED, `LOVEMYSELF  -  ${entry.year} YEARBOOK`);
      drawRule(cmds, MARGIN_X, PAGE_W - MARGIN_X, PAGE_H - 44, RULE_LINE, 0.55);
    }
    pages.push(cmds);
    return cmds;
  };

  // ==================== PAGE 1: EDITORIAL COVER PAGE ====================
  const coverCmds = newPage(false);

  // Subtle decorative outer frame
  drawRect(coverCmds, 30, 30, PAGE_W - 60, PAGE_H - 60, BG_CREAM, RULE_LINE);

  // Top quiet emblem & kicker
  drawCenteredText(coverCmds, "F4", 9, PAGE_H - 115, INK_MUTED, "LOVEMYSELF  -  ANNUAL KEEPSAKE");
  drawRule(coverCmds, PAGE_W / 2 - 28, PAGE_W / 2 + 28, PAGE_H - 130, ACCENT_SAGE, 1.2);

  // Hero Year
  drawCenteredText(coverCmds, "F1", 68, PAGE_H - 225, INK_PRIMARY, String(entry.year));

  let coverY = PAGE_H - 266;
  if (entry.cover.themeWord.trim()) {
    const wordText = entry.cover.themeWord.trim().toUpperCase();
    const pillW = Math.min(CONTENT_W - 40, Math.max(110, estimateTextWidth(wordText, 10, "F5") + 38));
    const pillX = (PAGE_W - pillW) / 2;
    drawRect(coverCmds, pillX, coverY - 7, pillW, 24, CARD_SAGE, BORDER_SAGE);
    drawCenteredText(coverCmds, "F5", 10, coverY + 1, ACCENT_SAGE, wordText);
    coverY -= 44;
  }

  const subtitle =
    entry.cover.oneLineTitle.trim() || `A quiet reflection on ${entry.year}`;
  const titleLines = wrapPdfParagraphs(subtitle, CONTENT_W - 60, 20, "F3");
  for (const line of titleLines) {
    drawCenteredText(coverCmds, "F3", 20, coverY, INK_PRIMARY, line);
    coverY -= 27;
  }

  coverY -= 16;
  drawRule(coverCmds, MARGIN_X + 60, PAGE_W - MARGIN_X - 60, coverY, RULE_LINE, 0.7);
  coverY -= 32;

  // Favorite memory quote block
  if (entry.cover.favoriteMemory.trim()) {
    drawCenteredText(coverCmds, "F4", 8.5, coverY, INK_MUTED, "FAVORITE MEMORY");
    coverY -= 18;
    const memLines = wrapPdfParagraphs(entry.cover.favoriteMemory.trim(), CONTENT_W - 70, 12.5, "F1");
    for (const line of memLines.slice(0, 4)) {
      drawCenteredText(coverCmds, "F1", 12.5, coverY, INK_BODY, line);
      coverY -= 18;
    }
    coverY -= 18;
  }

  // Leaving Behind & Carrying Forward editorial cards
  const hasLeave = Boolean(entry.cover.leavingBehind.trim());
  const hasCarry = Boolean(entry.cover.carryingForward.trim());
  if (hasLeave || hasCarry) {
    const colGap = 16;
    const colW = (CONTENT_W - colGap) / 2;
    const leaveLines = hasLeave
      ? wrapPdfParagraphs(entry.cover.leavingBehind.trim(), colW - 28, 10.5, "F1")
      : [];
    const carryLines = hasCarry
      ? wrapPdfParagraphs(entry.cover.carryingForward.trim(), colW - 28, 10.5, "F1")
      : [];
    const maxLines = Math.max(leaveLines.length, carryLines.length, 1);
    const boxH = Math.max(66, 36 + maxLines * 15);
    const boxBottom = coverY - boxH;

    if (hasLeave) {
      drawRect(coverCmds, MARGIN_X, boxBottom, colW, boxH, CARD_SOFT, RULE_LINE);
      drawText(coverCmds, "F5", 8, MARGIN_X + 14, boxBottom + boxH - 18, INK_MUTED, "LEAVING BEHIND");
      let ly = boxBottom + boxH - 35;
      for (const line of leaveLines.slice(0, 5)) {
        drawText(coverCmds, "F1", 10.5, MARGIN_X + 14, ly, INK_PRIMARY, line);
        ly -= 15;
      }
    }
    if (hasCarry) {
      const cx = hasLeave ? MARGIN_X + colW + colGap : MARGIN_X;
      const cw = hasLeave ? colW : CONTENT_W;
      drawRect(coverCmds, cx, boxBottom, cw, boxH, CARD_SAGE, BORDER_SAGE);
      drawText(coverCmds, "F5", 8, cx + 14, boxBottom + boxH - 18, ACCENT_SAGE, "CARRYING FORWARD");
      let cy = boxBottom + boxH - 35;
      for (const line of carryLines.slice(0, 5)) {
        drawText(coverCmds, "F1", 10.5, cx + 14, cy, INK_PRIMARY, line);
        cy -= 15;
      }
    }
    coverY = boxBottom - 26;
  }

  // Culture & Small Anchors footer section
  const favs = entry.cover.favorites;
  const favRows = [
    favs.bookOrRead.trim() ? ["Book / Read", favs.bookOrRead.trim()] : null,
    favs.songOrAlbum.trim() ? ["Song / Album", favs.songOrAlbum.trim()] : null,
    favs.showOrFilm.trim() ? ["Show / Film", favs.showOrFilm.trim()] : null,
    favs.smallJoy.trim() ? ["Small Joy", favs.smallJoy.trim()] : null,
  ].filter(Boolean) as [string, string][];

  if (favRows.length > 0 && coverY > 135) {
    drawText(coverCmds, "F4", 8.5, MARGIN_X, coverY, INK_MUTED, "CULTURE & SMALL ANCHORS");
    coverY -= 14;
    drawRule(coverCmds, MARGIN_X, PAGE_W - MARGIN_X, coverY, RULE_LINE, 0.5);
    coverY -= 18;
    for (const [label, val] of favRows) {
      if (coverY < 90) break;
      drawText(coverCmds, "F5", 9.5, MARGIN_X, coverY, ACCENT_OAT, `${label}:`);
      drawText(coverCmds, "F1", 10.5, MARGIN_X + 92, coverY, INK_BODY, val.slice(0, 74));
      coverY -= 17;
    }
  }

  const savedDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  drawCenteredText(
    coverCmds,
    "F4",
    8.5,
    56,
    INK_MUTED,
    `Private keepsake exported on ${savedDate}`
  );

  // ==================== CHAPTER PAGES ====================
  const { blocks, hasAnyAnswers } = collectExportBlocks(entry);
  let cmds = newPage(true);
  let cursorY = TOP_Y;

  const ensureSpace = (neededPt: number) => {
    if (cursorY - neededPt < BOTTOM_Y) {
      cmds = newPage(true);
      cursorY = TOP_Y;
    }
  };

  for (const block of blocks) {
    // Keep chapter header together with its first question and at least 2 answer lines (zero orphan headers)
    const firstItem = block.items[0];
    const firstQLines = firstItem
      ? wrapPdfParagraphs(firstItem.question, CONTENT_W, 11.5, "F2").length
      : 1;
    const firstBonusSpace = firstItem && !firstItem.essential ? 12 : 0;
    ensureSpace(67 + firstBonusSpace + firstQLines * 15.5 + 52);

    const numLabel = `CHAPTER ${String(block.index).padStart(2, "0")}`;
    drawText(cmds, "F5", 8.5, MARGIN_X, cursorY, ACCENT_SAGE, numLabel);
    cursorY -= 20;

    drawText(cmds, "F2", 18, MARGIN_X, cursorY, INK_PRIMARY, block.title);
    cursorY -= 15;

    drawText(cmds, "F3", 10.5, MARGIN_X, cursorY, INK_MUTED, block.subtitle);
    cursorY -= 10;
    drawRule(cmds, MARGIN_X, PAGE_W - MARGIN_X, cursorY, RULE_LINE, 0.7);
    cursorY -= 22;

    for (const item of block.items) {
      const qLines = wrapPdfParagraphs(item.question, CONTENT_W, 11.5, "F2");
      const aLines = item.answer
        ? wrapPdfParagraphs(item.answer, CONTENT_W - 14, 11, "F1")
        : [];

      // Keep question header with at least 2 answer lines
      ensureSpace((item.essential ? 0 : 12) + qLines.length * 15.5 + 48);

      if (!item.essential) {
        drawText(cmds, "F4", 8, MARGIN_X, cursorY, ACCENT_OAT, "BONUS OBSERVATION");
        cursorY -= 12;
      }

      for (const qLine of qLines) {
        drawText(cmds, "F2", 11.5, MARGIN_X, cursorY, INK_PRIMARY, qLine);
        cursorY -= 15.5;
      }
      cursorY -= 4;

      if (aLines.length > 0) {
        for (const aLine of aLines) {
          ensureSpace(18);
          if (aLine === "") {
            cursorY -= 8;
          } else {
            // Seamless vertical sage-tinted accent rail beside each reflection paragraph
            drawRect(cmds, MARGIN_X + 1.5, cursorY - 4, 1.6, 16.2, BORDER_SAGE);
            drawText(cmds, "F1", 11, MARGIN_X + 13, cursorY, INK_BODY, aLine);
            cursorY -= 16;
          }
        }
      } else if (!hasAnyAnswers) {
        // Print 3 calm journal lines for blank keepsake workbook
        for (let l = 0; l < 3; l++) {
          ensureSpace(22);
          cursorY -= 18;
          drawRule(cmds, MARGIN_X, PAGE_W - MARGIN_X, cursorY, RULE_LINE, 0.5);
        }
      }

      cursorY -= 16;
    }

    cursorY -= 14;
  }

  // Quiet editorial colophon at the end of the final chapter
  if (cursorY - 56 > BOTTOM_Y) {
    cursorY -= 12;
    drawRule(cmds, PAGE_W / 2 - 28, PAGE_W / 2 + 28, cursorY, BORDER_SAGE, 0.9);
    cursorY -= 18;
    drawCenteredText(
      cmds,
      "F3",
      10,
      cursorY,
      INK_MUTED,
      `End of ${entry.year} Yearbook  -  LoveMyself`
    );
  }

  // Stamp calm page numbers onto chapter pages (skip cover page 1)
  const totalPages = pages.length;
  for (let p = 1; p < totalPages; p++) {
    drawCenteredText(
      pages[p],
      "F4",
      8.5,
      36,
      INK_MUTED,
      `${p + 1} / ${totalPages}`
    );
  }

  // Assemble PDF 1.4 binary byte stream with accurate xref table
  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length; // 1-indexed object number
  };

  const catalogNum = addObj(""); // placeholder 1
  const pagesNum = addObj(""); // placeholder 2
  const f1Num = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>");
  const f2Num = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>");
  const f3Num = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>");
  const f4Num = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const f5Num = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const fontDict = `/Font << /F1 ${f1Num} 0 R /F2 ${f2Num} 0 R /F3 ${f3Num} 0 R /F4 ${f4Num} 0 R /F5 ${f5Num} 0 R >>`;
  const pageObjNums: number[] = [];

  for (const pageCmds of pages) {
    const streamStr = pageCmds.join("\n");
    const contentNum = addObj(
      `<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream`
    );
    const pageNum = addObj(
      `<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << ${fontDict} >> /Contents ${contentNum} 0 R >>`
    );
    pageObjNums.push(pageNum);
  }

  objects[catalogNum - 1] = `<< /Type /Catalog /Pages ${pagesNum} 0 R >>`;
  objects[pagesNum - 1] = `<< /Type /Pages /Count ${pageObjNums.length} /Kids [${pageObjNums
    .map((n) => `${n} 0 R`)
    .join(" ")}] >>`;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    byteOffset += bytes.length;
  };

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(byteOffset);
    pushStr(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefOffset = byteOffset;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogNum} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}

/* ============================================================================
 * 2. STANDARDS-COMPLIANT .DOCX GENERATOR (OOXML + ZIP STORE, 0 dependencies)
 *    Opens natively in Microsoft Word, Google Docs, Apple Pages & Quick Look
 *    with zero format warnings.
 * ========================================================================== */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipStore(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const data = file.data;
    const checksum = crc32(data);

    // Local File Header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // method 0 = STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    // Central Directory Header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    offset += lh.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of [...localParts, ...centralParts, eocd]) {
    result.set(p, pos);
    pos += p.length;
  }
  return result;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wParagraph(
  text: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    sizeHalfPt?: number;
    color?: string;
    spaceBefore?: number;
    spaceAfter?: number;
    shadingFill?: string;
    borderBottom?: string;
    indentLeft?: number;
    align?: "left" | "center";
  }
): string {
  const pPr: string[] = [];
  if (opts?.align === "center") pPr.push(`<w:jc w:val="center"/>`);
  if (opts?.spaceBefore !== undefined || opts?.spaceAfter !== undefined) {
    pPr.push(
      `<w:spacing w:before="${opts.spaceBefore ?? 0}" w:after="${opts.spaceAfter ?? 120}" w:line="320" w:lineRule="auto"/>`
    );
  } else {
    pPr.push(`<w:spacing w:after="120" w:line="320" w:lineRule="auto"/>`);
  }
  if (opts?.indentLeft) {
    pPr.push(`<w:ind w:left="${opts.indentLeft}"/>`);
  }
  if (opts?.shadingFill) {
    pPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${opts.shadingFill}"/>`);
  }
  if (opts?.borderBottom) {
    pPr.push(
      `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="${opts.borderBottom}"/></w:pBdr>`
    );
  }

  const rPr: string[] = [`<w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>`];
  if (opts?.bold) rPr.push(`<w:b/>`);
  if (opts?.italic) rPr.push(`<w:i/>`);
  if (opts?.sizeHalfPt) {
    rPr.push(`<w:sz w:val="${opts.sizeHalfPt}"/><w:szCs w:val="${opts.sizeHalfPt}"/>`);
  }
  if (opts?.color) rPr.push(`<w:color w:val="${opts.color}"/>`);

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const runs = lines
    .map(
      (line, i) =>
        `${i > 0 ? "<w:br/>" : ""}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`
    )
    .join("");

  return `<w:p><w:pPr>${pPr.join("")}</w:pPr><w:r><w:rPr>${rPr.join("")}</w:rPr>${runs}</w:r></w:p>`;
}

export function buildYearbookDocxBlob(entry: YearbookEntry): Blob {
  const { blocks, hasAnyAnswers } = collectExportBlocks(entry);
  const bodyParts: string[] = [];

  bodyParts.push(
    wParagraph(`LOVEMYSELF - ANNUAL KEEPSAKE`, {
      sizeHalfPt: 18,
      color: "7A7065",
      align: "center",
      spaceAfter: 80,
    })
  );
  bodyParts.push(
    wParagraph(`${entry.year} Yearbook`, {
      bold: true,
      sizeHalfPt: 56,
      color: "2E2721",
      align: "center",
      spaceAfter: 100,
    })
  );

  if (entry.cover.themeWord.trim()) {
    bodyParts.push(
      wParagraph(`Theme: ${entry.cover.themeWord.trim()}`, {
        bold: true,
        sizeHalfPt: 24,
        color: "6C8064",
        align: "center",
        spaceAfter: 120,
      })
    );
  }
  if (entry.cover.oneLineTitle.trim()) {
    bodyParts.push(
      wParagraph(entry.cover.oneLineTitle.trim(), {
        italic: true,
        sizeHalfPt: 28,
        color: "3F3730",
        align: "center",
        spaceAfter: 240,
      })
    );
  }

  if (entry.cover.favoriteMemory.trim()) {
    bodyParts.push(
      wParagraph(`Favorite Memory: ${entry.cover.favoriteMemory.trim()}`, {
        sizeHalfPt: 22,
        color: "3F3730",
        shadingFill: "F4EFE7",
        spaceBefore: 80,
        spaceAfter: 120,
      })
    );
  }
  if (entry.cover.leavingBehind.trim()) {
    bodyParts.push(
      wParagraph(`Leaving Behind: ${entry.cover.leavingBehind.trim()}`, {
        sizeHalfPt: 22,
        color: "3F3730",
        shadingFill: "F4EFE7",
        spaceAfter: 120,
      })
    );
  }
  if (entry.cover.carryingForward.trim()) {
    bodyParts.push(
      wParagraph(`Carrying Forward: ${entry.cover.carryingForward.trim()}`, {
        sizeHalfPt: 22,
        color: "2E2721",
        shadingFill: "ECF1EA",
        spaceAfter: 180,
      })
    );
  }

  const favs = entry.cover.favorites;
  const favItems = [
    favs.bookOrRead.trim() ? `Book / Read: ${favs.bookOrRead.trim()}` : "",
    favs.songOrAlbum.trim() ? `Song / Album: ${favs.songOrAlbum.trim()}` : "",
    favs.showOrFilm.trim() ? `Show / Film: ${favs.showOrFilm.trim()}` : "",
    favs.smallJoy.trim() ? `Small Joy: ${favs.smallJoy.trim()}` : "",
  ].filter(Boolean);

  if (favItems.length > 0) {
    bodyParts.push(
      wParagraph("Culture & Small Anchors", {
        bold: true,
        sizeHalfPt: 22,
        color: "7A7065",
        spaceBefore: 160,
        spaceAfter: 80,
        borderBottom: "DDD4C8",
      })
    );
    for (const line of favItems) {
      bodyParts.push(
        wParagraph(line, { sizeHalfPt: 21, color: "3F3730", indentLeft: 240, spaceAfter: 60 })
      );
    }
  }

  for (const block of blocks) {
    bodyParts.push(
      wParagraph(`${String(block.index).padStart(2, "0")}. ${block.title}`, {
        bold: true,
        sizeHalfPt: 32,
        color: "2E2721",
        spaceBefore: 340,
        spaceAfter: 40,
        borderBottom: "DDD4C8",
      })
    );
    bodyParts.push(
      wParagraph(block.subtitle, {
        italic: true,
        sizeHalfPt: 20,
        color: "7A7065",
        spaceAfter: 160,
      })
    );

    for (const item of block.items) {
      if (!item.essential) {
        bodyParts.push(
          wParagraph("Bonus observation", {
            bold: true,
            sizeHalfPt: 17,
            color: "9E8364",
            spaceBefore: 80,
            spaceAfter: 20,
          })
        );
      }
      bodyParts.push(
        wParagraph(item.question, {
          bold: true,
          sizeHalfPt: 23,
          color: "2E2721",
          spaceBefore: item.essential ? 120 : 20,
          spaceAfter: 80,
        })
      );
      bodyParts.push(
        wParagraph(
          item.answer || (hasAnyAnswers ? "" : "Write your reflection here..."),
          {
            italic: !item.answer,
            sizeHalfPt: 22,
            color: item.answer ? "3F3730" : "998E82",
            indentLeft: 220,
            spaceAfter: 180,
          }
        )
      );
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join("\n    ")}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1260" w:right="1260" w:bottom="1260" w:left="1260"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const wordRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`;

  const enc = new TextEncoder();
  const zipBytes = buildZipStore([
    { name: "[Content_Types].xml", data: enc.encode(contentTypesXml) },
    { name: "_rels/.rels", data: enc.encode(relsXml) },
    { name: "word/_rels/document.xml.rels", data: enc.encode(wordRelsXml) },
    { name: "word/document.xml", data: enc.encode(documentXml) },
  ]);

  return new Blob([zipBytes as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

/* ============================================================================
 * 3. CLEAN BROWSER PRINT VIEW (for physical paper or OS Save-as-PDF)
 * ========================================================================== */

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function openYearbookPrintView(entry: YearbookEntry) {
  if (typeof window === "undefined") return;
  const { blocks } = collectExportBlocks(entry);
  const favs = entry.cover.favorites;
  const favRows = [
    favs.bookOrRead.trim() ? `<li><strong>Book / Read:</strong> ${escapeHtml(favs.bookOrRead.trim())}</li>` : "",
    favs.songOrAlbum.trim() ? `<li><strong>Song / Album:</strong> ${escapeHtml(favs.songOrAlbum.trim())}</li>` : "",
    favs.showOrFilm.trim() ? `<li><strong>Show / Film:</strong> ${escapeHtml(favs.showOrFilm.trim())}</li>` : "",
    favs.smallJoy.trim() ? `<li><strong>Small Joy:</strong> ${escapeHtml(favs.smallJoy.trim())}</li>` : "",
  ].filter(Boolean);

  const chapterHtml = blocks
    .map(
      (b) => `
      <section class="chapter">
        <div class="ch-num">Chapter ${String(b.index).padStart(2, "0")}</div>
        <h2>${escapeHtml(b.title)}</h2>
        <p class="ch-sub">${escapeHtml(b.subtitle)}</p>
        ${b.items
          .map(
            (it) => `
          <div class="qa">
            ${!it.essential ? `<div class="bonus">Bonus observation</div>` : ""}
            <h3>${escapeHtml(it.question)}</h3>
            ${
              it.answer
                ? `<p class="ans">${escapeHtml(it.answer).replace(/\n/g, "<br/>")}</p>`
                : `<div class="blank-lines"><div></div><div></div><div></div></div>`
            }
          </div>`
          )
          .join("")}
      </section>`
    )
    .join("");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${entry.year} Yearbook - LoveMyself</title>
  <style>
    @page { size: letter; margin: 0.75in; }
    body { font-family: Georgia, "Iowan Old Style", serif; color: #2e2721; background: #faf7f2; margin: 0; padding: 36px; line-height: 1.65; }
    .cover { min-height: 82vh; display: flex; flex-direction: column; justify-content: center; text-align: center; page-break-after: always; border: 1px solid #ddd4c8; padding: 48px 36px; border-radius: 16px; }
    .kicker { font-family: -apple-system, sans-serif; font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #7a7065; }
    h1 { font-size: 64px; font-weight: 400; margin: 16px 0 8px; }
    .theme { display: inline-block; margin: 6px auto 16px; padding: 4px 14px; border-radius: 999px; border: 1px solid #6c8064; color: #54684d; font-family: -apple-system, sans-serif; font-size: 12px; }
    .title { font-style: italic; font-size: 22px; color: #3f3730; margin: 0 0 28px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; text-align: left; max-width: 560px; margin: 18px auto 0; }
    .box { background: #f2ece2; border: 1px solid #e0d8cc; border-radius: 12px; padding: 14px 16px; font-size: 13px; }
    .box.sage { background: #ecf1ea; border-color: #c7d4c2; }
    .box label { display: block; font-family: -apple-system, sans-serif; font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: #7a7065; margin-bottom: 4px; }
    .favs { list-style: none; padding: 0; margin: 28px auto 0; max-width: 480px; text-align: left; font-size: 13px; color: #4a423a; }
    .favs li { margin-bottom: 4px; }
    .chapter { margin-bottom: 34px; break-inside: avoid-page; }
    .ch-num { font-family: -apple-system, sans-serif; font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase; color: #6c8064; }
    h2 { font-size: 24px; font-weight: 400; margin: 4px 0 2px; }
    .ch-sub { font-style: italic; font-size: 13px; color: #7a7065; margin: 0 0 14px; padding-bottom: 8px; border-bottom: 1px solid #ddd4c8; }
    .qa { margin-bottom: 18px; break-inside: avoid; }
    .bonus { font-family: -apple-system, sans-serif; font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: #9e8364; margin-bottom: 2px; }
    h3 { font-size: 14px; margin: 0 0 6px; color: #2e2721; }
    .ans { margin: 0; padding-left: 12px; border-left: 2px solid #ddd4c8; font-size: 13.5px; color: #3f3730; }
    .blank-lines div { height: 22px; border-bottom: 1px solid #ddd4c8; }
    @media print { body { background: #fff; padding: 0; } .cover { border-color: #ddd4c8; } }
  </style>
</head>
<body>
  <div class="cover">
    <div class="kicker">LoveMyself · Annual Keepsake</div>
    <h1>${entry.year}</h1>
    ${entry.cover.themeWord.trim() ? `<div class="theme">${escapeHtml(entry.cover.themeWord.trim())}</div>` : ""}
    <p class="title">${escapeHtml(entry.cover.oneLineTitle.trim() || `A quiet reflection on ${entry.year}`)}</p>
    ${entry.cover.favoriteMemory.trim() ? `<p style="max-width:480px;margin:0 auto 14px;font-size:14px;color:#4a423a;">${escapeHtml(entry.cover.favoriteMemory.trim())}</p>` : ""}
    ${
      entry.cover.leavingBehind.trim() || entry.cover.carryingForward.trim()
        ? `<div class="grid">
            ${entry.cover.leavingBehind.trim() ? `<div class="box"><label>Leaving behind</label>${escapeHtml(entry.cover.leavingBehind.trim())}</div>` : ""}
            ${entry.cover.carryingForward.trim() ? `<div class="box sage"><label>Carrying forward</label>${escapeHtml(entry.cover.carryingForward.trim())}</div>` : ""}
          </div>`
        : ""
    }
    ${favRows.length > 0 ? `<ul class="favs">${favRows.join("")}</ul>` : ""}
  </div>
  ${chapterHtml}
  <script>window.addEventListener('load', () => setTimeout(() => window.print(), 180));</script>
</body>
</html>`;

  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
}

export function buildYearbookExport(
  entry: YearbookEntry,
  format: YearbookExportFormat
): { blob: Blob; filename: string } {
  const filename = getYearbookFilename(entry.year, format);
  if (format === "pdf") {
    return { blob: buildYearbookPdfBlob(entry), filename };
  }
  if (format === "docx") {
    return { blob: buildYearbookDocxBlob(entry), filename };
  }
  return { blob: buildYearbookMarkdownBlob(entry), filename };
}
