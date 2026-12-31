import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function exists(relPath) {
  return fs.existsSync(path.join(ROOT, relPath));
}

test("Navigation: BrandSpaceSwitcher is always rendered in LoveMyself & LoveOurselves sidebars", () => {
  const appShell = read("src/components/AppShell.tsx");
  assert.match(appShell, /<BrandSpaceSwitcher\b/);
  assert.doesNotMatch(
    appShell,
    /space === "ourselves" \|\| workspacePrefs\.showCouplesSpace/,
    "AppShell must not hide BrandSpaceSwitcher behind showCouplesSpace in LoveMyself"
  );

  const welcome = read("src/components/WelcomeIntroModal.tsx");
  assert.match(welcome, /isOurselvesHidden/);
  assert.match(welcome, /setOurselvesHidden/);
});

test("Navigation: Mobile header resolves page labels across all rooms even in Simple mode", () => {
  const appShell = read("src/components/AppShell.tsx");
  assert.match(appShell, /const allSpaceRooms = space === "ourselves" \? OURSELVES_ROOMS : MYSELF_ROOMS;/);
  assert.match(appShell, /getMobilePageLabel\(\s*pathname,\s*allSpaceRooms,/);
});

test("Navigation: Command Palette dispatches same-route tab events for Journey & Connections", () => {
  const palette = read("src/components/CommandPaletteModal.tsx");
  assert.match(palette, /lovemyself:journey-tab/);
  assert.match(palette, /lovemyself:connections-tab/);
});

test("Navigation: Library has its own /library route and is cached by the service worker", () => {
  assert.equal(exists("src/app/library/page.tsx"), true);
  const sw = read("public/sw.js");
  assert.match(sw, /"\/library"/);
});

test("Splash curtain: does not hide or disable fallback controls when readyWhileTyping is true", () => {
  const splash = read("src/components/InitialLaunchSplash.tsx");
  assert.match(splash, /id="lm-splash-fallback"/);
  assert.match(splash, /aria-hidden=\{!readyWhileTyping\}/);
  assert.match(splash, /readyWhileTyping\s*\?\s*\{\s*opacity:\s*1,\s*pointerEvents:\s*"auto"\s*\}/);
  assert.match(splash, /window\.removeEventListener\("keydown", window\.__lmSplashKeyHandler, true\)/);
});

test("Take a Breath: preserves arrival beat, avoids clinical Bilateral UI copy, and unmutes Soft voice", () => {
  const modal = read("src/components/PauseGroundModal.tsx");
  assert.match(modal, /useState<ModalStage>\("invite"\)/);
  assert.match(modal, /Side-to-side/);
  assert.doesNotMatch(modal, />\s*Bilateral\s*</, "User-facing buttons should say Side-to-side");
  assert.doesNotMatch(modal, /label:\s*"Bilateral"/, "Tab labels should say Side-to-side");
  assert.match(modal, /if \(next && soundMuted\)/, "Enabling Soft voice while muted must unmute audio");
  assert.match(modal, /if \(durationSec > 0 && elapsedSecRef\.current >= durationSec\)/, "Back from Body must reset completed timer");
});

test("Calm tone: no loneliness copy, dev jargon, or scolding labels in core UI", () => {
  const gentle = read("src/components/GentlePresence.tsx");
  assert.match(gentle, /SanctuaryCandleGlyph/);
  assert.doesNotMatch(gentle, /days with yourself/i);

  const reviewStory = read("src/lib/reviewStory.ts");
  assert.doesNotMatch(reviewStory, /stayed with yourself/i);
  assert.doesNotMatch(
    reviewStory,
    /start\.toISOString\(\)\.slice\(0, 10\)|end\.toISOString\(\)\.slice\(0, 10\)/,
    "Review snapshot date window must use local dates, not UTC toISOString()"
  );

  const talkMobile = read("src/modules/talk/WebMobileTalkStage.tsx");
  assert.doesNotMatch(talkMobile, /Zero-sycophancy reflection/i);

  const practice = read("src/modules/practice/components/PracticeStudio.tsx");
  assert.doesNotMatch(practice, /"OLD HABIT"/);

  const vault = read("src/app/vault/page.tsx");
  assert.doesNotMatch(vault, /zero cloud sync/i);
  assert.doesNotMatch(vault, /0600 permissions/i);
});

test("Review & Story Deck: prevents duplicate closing Finish pill, stale timeframe review, and 1-day duplicate date", () => {
  const deck = read("src/components/ReviewStoryDeck.tsx");
  assert.doesNotMatch(deck, /isLast \? "Finish" : "Next"/);
  assert.match(deck, /currentSlide\.wave\.length > 1/);

  const reviewsPage = read("src/app/reviews/page.tsx");
  assert.match(reviewsPage, /r\.id === activeId && r\.periodType === period/);
  assert.match(reviewsPage, /setActiveId\(matching \? matching\.id : null\)/);
});

test("De-gamified rooms: Quiet Keys Calm mode, Appendix, and Timeless Library stay calm", () => {
  const qk = read("src/components/QuietKeysGame.tsx");
  assert.match(qk, /if \(!viaTrace && mode === "tempo"\)/);
  assert.match(qk, /mode === "tempo" && \(streak > 0 \|\| flowLevel > 1\)/);

  const appendix = read("src/modules/appendix/AppendixView.tsx");
  assert.doesNotMatch(appendix, /AppendixReviewBar/);
  assert.doesNotMatch(appendix, /Needs review/);
  assert.doesNotMatch(appendix, /Stalest first/);

  const library = read("src/modules/epiphanies/TimelessLibraryPanel.tsx");
  assert.doesNotMatch(library, /All 96 open/);
  assert.match(library, /openItems\.length === 0 && \(Boolean\(deferredSearch\.trim\(\)\) \|\| !nextUnturnedItem\)/);
});

test("Numberless calm parity: showScores and hideNumericValues wired across LoveMyself & LoveOurselves", () => {
  const calmCharts = read("src/components/CalmCharts.tsx");
  assert.match(calmCharts, /export function CalmRadarChart[\s\S]*?hideNumericValues = false/);
  assert.match(calmCharts, /export function CalmSparklineChart[\s\S]*?hideNumericValues = false/);

  for (const file of [
    "src/modules/scorecard/ScorecardView.tsx",
    "src/modules/assessment/components/AssessmentFlow.tsx",
    "src/modules/couples/components/CouplesSummaryView.tsx",
  ]) {
    const src = read(file);
    assert.match(src, /hideNumericValues=\{!showScores\}/, `${file} must pass hideNumericValues={!showScores}`);
  }

  for (const file of [
    "src/app/check-in/page.tsx",
    "src/app/analytics/page.tsx",
    "src/modules/couples/components/CouplesCheckInView.tsx",
    "src/modules/couples/components/CouplesPracticeView.tsx",
  ]) {
    const src = read(file);
    assert.match(src, /subscribeWorkspacePrefs/, `${file} must subscribe to showScores workspace prefs`);
  }
});

test("Mobile Scenarios & Library edge cases: vignette wrapper, filter resets, and clear-filter escape", () => {
  const practice = read("src/modules/practice/components/PracticeStudio.tsx");
  assert.match(practice, /<div className="hidden sm:block shrink-0">\s*<ScenarioVignette/);
  assert.match(practice, /setExpandedMobileGroups\(\{\}\)/);

  const connections = read("src/modules/connections/ConnectionsView.tsx");
  assert.match(connections, /Clear filter/);
  assert.doesNotMatch(connections, /ConnectionFreshnessDots/);
});

test("Typography hygiene: no em dashes in core updated UI files", () => {
  const files = [
    "src/components/AppShell.tsx",
    "src/components/BrandSpaceSwitcher.tsx",
    "src/components/CalmCharts.tsx",
    "src/components/GentlePresence.tsx",
    "src/components/InitialLaunchSplash.tsx",
    "src/components/PauseGroundModal.tsx",
    "src/components/PrivacyLockScreen.tsx",
    "src/components/ReviewStoryDeck.tsx",
    "src/components/WelcomeIntroModal.tsx",
    "src/lib/reviewStory.ts",
    "src/app/reviews/page.tsx",
    "src/app/check-in/page.tsx",
    "src/app/analytics/page.tsx",
    "src/app/vault/page.tsx",
    "src/modules/appendix/AppendixView.tsx",
    "src/modules/epiphanies/TimelessLibraryPanel.tsx",
    "src/modules/practice/components/PracticeStudio.tsx",
    "src/modules/scorecard/ScorecardView.tsx",
    "src/modules/couples/components/CouplesSummaryView.tsx",
  ];
  for (const file of files) {
    const src = read(file);
    assert.equal(src.includes("\u2014"), false, `Unexpected em dash found in ${file}`);
  }
});

test("Performance guardrails: zero-dependency SVG CalmCharts, lazy AppShell, throttled storage scan, fast SQLite handle", () => {
  const chartsSrc = read("src/components/CalmCharts.tsx");
  assert.doesNotMatch(
    chartsSrc,
    /from\s+["']recharts["']/,
    "CalmCharts should stay pure SVG without pulling Recharts into Home/Assessment/Couples"
  );

  const shellSrc = read("src/components/AppShell.tsx");
  assert.doesNotMatch(
    shellSrc,
    /^import\s+.*from\s+["']@\/lib\/couplesStore["']/m,
    "AppShell should lazy-import couplesStore instead of bundling it in /layout"
  );
  assert.doesNotMatch(
    shellSrc,
    /^import\s+\{\s*OfflineBanner\s*\}\s+from\s+["']@\/components\/OfflineBanner["']/m,
    "AppShell should dynamically import OfflineBanner"
  );

  const storageSrc = read("src/lib/storageHealth.ts");
  const throttleIdx = storageSrc.indexOf("now - lastCheckMs");
  const measureIdx = storageSrc.indexOf("measureLocalStorage()", throttleIdx);
  assert.ok(
    throttleIdx > 0 && measureIdx > throttleIdx,
    "checkStorageHealthThreshold must check the 10s throttle BEFORE scanning localStorage"
  );

  const dbSrc = read("src/db/index.ts");
  const fastPathIdx = dbSrc.indexOf("globalThis.__mirrorSqlite && globalThis.__mirrorSqlite.open");
  const ensureDirIdx = dbSrc.indexOf("ensureDataDirectories();", fastPathIdx);
  assert.ok(
    fastPathIdx > 0 && ensureDirIdx > fastPathIdx,
    "getSqlite must fast-path an already open handle before calling ensureDataDirectories"
  );

  // Ensure lazy AudioSanctuary still wakes saved ambient music on mobile & collapsed sidebar
  assert.match(
    shellSrc,
    /mirror_audio_sanctuary_v2[\s\S]*?ensureAmbientRunning/,
    "AppShell must wake saved Ambient Notes playback on first gesture even when sidebar is unmounted on mobile"
  );
});

test("Yearbook: Journey navigation, encrypted sync, clean prompts, and zero em dashes", () => {
  const shellSrc = read("src/components/AppShell.tsx");
  assert.match(shellSrc, /href:\s*["']\/insights\?tab=yearbook["']/);
  assert.match(shellSrc, /journeyTab:\s*["']yearbook["']/);

  const insightsSrc = read("src/app/insights/page.tsx");
  assert.match(insightsSrc, /YearbookView/);
  assert.match(insightsSrc, /visited\.yearbook/);

  const syncSrc = read("src/lib/encryptedSync.ts");
  assert.match(syncSrc, /mergeYearbookStores/);
  assert.match(syncSrc, /yearbook:\s*localYearbook/);

  const yearbookSrc = read("src/modules/yearbook/YearbookView.tsx");
  assert.match(yearbookSrc, /Reflect on \{activeYear\}/);
  assert.match(yearbookSrc, /Continue \{activeYear\}/);
  assert.match(yearbookSrc, /completion\.isComplete/);
  assert.match(yearbookSrc, /Jump to any chapter/);
  assert.match(yearbookSrc, /Go deeper/);
  assert.match(yearbookSrc, /sfx\.chapterSettle/);
  assert.match(yearbookSrc, /sfx\.yearbookComplete/);

  const audioSrc = read("src/lib/audioController.ts");
  for (const id of [
    "felt_piano",
    "soft_rain",
    "brown_noise",
    "bilateral_drift",
    "forest_breeze",
    "warm_hearth",
  ]) {
    assert.ok(audioSrc.includes(id), `Missing ambient soundscape ${id}`);
  }
  assert.match(audioSrc, /latencyHint:\s*["']playback["']/, "Ambient AudioContext should use playback latencyHint");
  assert.match(audioSrc, /Math\.sin\(angle\)[\s\S]*?Math\.cos\(angle\)/, "Noise loop should use equal-power sin/cos crossfade");
  assert.match(audioSrc, /setExternalAudioActive\(true\)/, "Ambient audio should coordinate with sfx idle suspend");
  const audioPopoverSrc = read("src/components/AudioSanctuaryPopover.tsx");
  assert.match(audioPopoverSrc, /AMBIENT_SOUNDSCAPES/);
  assert.match(audioPopoverSrc, /z-\[130\]/, "Sound Sanctuary popover must render above mobile drawer (z-95)");
  assert.equal(audioPopoverSrc.includes("\u2014"), false, "No em dashes in AudioSanctuaryPopover.tsx");
  const remindersPopoverSrc = read("src/components/RemindersPopover.tsx");
  assert.match(remindersPopoverSrc, /z-\[130\]/, "Reminders popover must render above mobile drawer (z-95)");

  for (const file of [
    "src/modules/yearbook/prompts.ts",
    "src/modules/yearbook/storage.ts",
    "src/modules/yearbook/YearbookView.tsx",
    "src/modules/yearbook/exporters.ts",
    "src/modules/yearbook/YearbookExportControl.tsx",
  ]) {
    const src = read(file);
    assert.equal(src.includes("\u2014"), false, `Unexpected em dash found in ${file}`);
  }

  const exportersSrc = read("src/modules/yearbook/exporters.ts");
  assert.match(exportersSrc, /%PDF-1\.4/, "PDF exporter must emit valid PDF 1.4 header");
  assert.match(exportersSrc, /word\/document\.xml/, "DOCX exporter must emit OOXML document.xml");
  assert.match(exportersSrc, /buildYearbookMarkdownBlob/, "Markdown exporter must be present");

  const openDownloadsSrc = read("src/app/api/system/open-downloads/route.ts");
  assert.match(openDownloadsSrc, /execFile\(/, "open-downloads must use execFile, never shell exec");
  assert.match(openDownloadsSrc, /SAFE_YEARBOOK_FILENAME/, "open-downloads must allowlist filename strictly");

  const yearbookStorageSrc = read("src/modules/yearbook/storage.ts");
  assert.match(yearbookStorageSrc, /kind: "yearbook_cover"/, "Yearbook Story Deck should use dedicated yearbook_cover slide");
  assert.match(yearbookStorageSrc, /kind: "yearbook_memory"/, "Yearbook Story Deck should give Favorite Memory its own labeled slide");
  assert.match(yearbookStorageSrc, /kind: "yearbook_reflection"/, "Yearbook Story Deck should render chapter reflections with answer-first hierarchy");
  assert.match(yearbookStorageSrc, /kind: "yearbook_anchors"/, "Yearbook Story Deck should give Culture & Small Anchors its own labeled slide");
  assert.match(yearbookStorageSrc, /kind: "yearbook_closing"/, "Yearbook Story Deck should use dedicated yearbook_closing slide");

  const storyDeckSrc = read("src/components/ReviewStoryDeck.tsx");
  assert.match(storyDeckSrc, /Word of \{currentSlide\.year\}/, "Yearbook cover pill should clearly label Word of YYYY");
  assert.match(storyDeckSrc, /Leaving behind/, "Yearbook closing should clearly label Leaving behind");
  assert.match(storyDeckSrc, /Carrying forward/, "Yearbook closing should clearly label Carrying forward");
});

test("Support Circle: compact Table/Cards views, sorting options, search, and pin toggle", () => {
  const connSrc = read("src/modules/connections/ConnectionsView.tsx");
  assert.match(connSrc, /CIRCLE_SORT_OPTIONS/, "Support Circle must expose sort options");
  assert.match(connSrc, /longest_ago/, "Support Circle must support Longest since catch-up sort");
  assert.match(connSrc, /recent_checkin/, "Support Circle must support Recent catch-up sort");
  assert.match(connSrc, /name_asc/, "Support Circle must support A - Z sort");
  assert.match(connSrc, /circleViewMode === "table"/, "Support Circle must support compact Table view");
  assert.match(connSrc, /lg:grid-cols-3/, "Support Circle Cards view must fit 3 compact cards on desktop");
  assert.match(connSrc, /handleTogglePinConnection/, "Support Circle must wire pin toggle to API/webStore");
  assert.match(connSrc, /createPortal\(/, "Support Circle detail modal must portal to document.body above mobile nav bars");
});

test("Visual hygiene: zero unguarded radial-gradient or blur-2xl glow clipping across src/", () => {
  const violations = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && /\.(tsx|ts|css)$/.test(entry.name)) {
        const rel = path.relative(ROOT, full);
        if (rel === "src/lib/glow.ts") continue;
        const text = fs.readFileSync(full, "utf8");
        const lines = text.split("\n");
        lines.forEach((line, idx) => {
          // 1. Bare radial-gradient(circle, ...) or radial-gradient(circle at ...) without closest-side
          //    defaults to farthest-corner (box edge sits at 70.71%), causing hard circular clipping.
          //    Ignore tiny 1px dot-grid patterns (e.g., MindCanvasView).
          if (
            /radial-gradient\(\s*(circle|ellipse)\s*(,|at\s)/i.test(line) &&
            !/closest-side/i.test(line) &&
            !/1px\s*,\s*transparent\s+1px/i.test(line) &&
            !/rgba\(0,0,0,0\.12\)\s+100%/.test(line)
          ) {
            violations.push(`${rel}:${idx + 1} bare radial-gradient without closest-side (use radialGlow/atmosphericWash)`);
          }
          // 2. CSS filter blur-xl/2xl/3xl on rounded-full decorative glow divs clips against overflow-hidden parents
          if (
            /rounded-full/.test(line) &&
            /\bblur-(xl|2xl|3xl)\b/.test(line) &&
            !/backdrop-blur/.test(line)
          ) {
            violations.push(`${rel}:${idx + 1} blur-xl/2xl/3xl on rounded-full glow (use radialGlow instead)`);
          }
        });
      }
    }
  };
  walk(path.join(ROOT, "src"));
  assert.deepEqual(violations, [], `Found clip-prone glows:\n${violations.join("\n")}`);

  const appShellSrc = read("src/components/AppShell.tsx");
  assert.match(appShellSrc, /atmosphericWash\(/, "AppShell must use full-bleed atmosphericWash instead of bounded ovals");
  assert.doesNotMatch(appShellSrc, /w-\[960px\]/, "AppShell must not place bounded 960px oval divs that clip mid-viewport on mobile");

  const practiceSrc = read("src/modules/practice/components/PracticeStudio.tsx");
  assert.match(
    practiceSrc,
    /snap-x snap-mandatory scroll-px-4/,
    "Horizontal snap-x carousels with -mx-4 px-4 must set scroll-px-4 so snap-start cards align with page padding"
  );
  assert.match(
    practiceSrc,
    /showAllModalPatterns/,
    "Build Custom Scenario should scale via 3-row preview + View all patterns expander"
  );
  assert.match(
    practiceSrc,
    /previousCustomDraft/,
    "Build Custom Scenario should overwrite textarea on pattern selection with Undo safety net"
  );

  const softSpotsSrc = read("src/modules/soft-spots/SoftSpotsView.tsx");
  assert.match(
    softSpotsSrc,
    /useState<"grid" \| "list">\("grid"\)/,
    "Patterns should default to Card view so full titles and anchors are readable on mobile"
  );
  assert.match(
    softSpotsSrc,
    /aria-label="Patterns layout"\s+className="inline-flex/,
    "Patterns Card/List toggle must be visible on mobile (not hidden sm:inline-flex)"
  );

  const epiphaniesSrc = read("src/modules/epiphanies/EpiphaniesView.tsx");
  assert.match(
    epiphaniesSrc,
    /useState<"cards" \| "list">\("cards"\)/,
    "Epiphanies should default to Cards view"
  );
  assert.match(
    epiphaniesSrc,
    /aria-label="Epiphanies layout"/,
    "Epiphanies should expose Cards | List toggle"
  );

  const connSrc2 = read("src/modules/connections/ConnectionsView.tsx");
  assert.match(
    connSrc2,
    /aria-label="Library layout"/,
    "Library should expose Cards | List toggle"
  );

  const loopsSrc = read("src/modules/couples/components/CouplesLoopsView.tsx");
  assert.match(
    loopsSrc,
    /aria-label="Loops layout"/,
    "LoveOurselves Loops should expose unified Cards | List toggle"
  );

  const rotatingSrc = read("src/components/RotatingCalmText.tsx");
  assert.match(rotatingSrc, /useReducedMotion/, "RotatingCalmText must respect reduced motion");
  assert.match(practiceSrc, /RotatingCalmText/, "Custom Scenario loader should use RotatingCalmText");
  const liveSrc = read("src/app/live/page.tsx");
  assert.doesNotMatch(liveSrc, /qwen2\.5:14b/, "Live voice loader should use calm human copy instead of raw model names");

  // Scenarios: dynamic segmented progress bar, clean header skill placement, multi-turn custom generator
  assert.match(
    practiceSrc,
    /getScenarioStepCount\(activeScenario\.nodes\)/,
    "Active scenario progress bar must compute actual playable step count instead of hard-coding 3"
  );
  assert.doesNotMatch(
    practiceSrc,
    /Math\.max\(3,\s*activeScenario\.nodes\.length/,
    "PracticeStudio must not clamp totalTurns to a minimum of 3"
  );
  assert.doesNotMatch(
    practiceSrc,
    /aria-label="Interaction mode"[\s\S]{0,1200}?activeScenario\.dimensionLabel/,
    "Scenario skill label must sit under the left title, not beside the Tap | Type toggle"
  );
  const practiceApiSrc = read("src/app/api/practice/route.ts");
  assert.match(
    practiceApiSrc,
    /if \(validTurns\.length < 3\)/,
    "Custom scenario API must continue generation when local Ollama stops short of 3 turns"
  );
  assert.match(
    practiceApiSrc,
    /normalizeGeneratedTurnsToNodes/,
    "Custom scenario API must normalize generated turns and nextNodeId links"
  );
  assert.match(
    practiceSrc,
    /How do you respond\?/,
    "Scenarios must clearly distinguish speaker line from tappable reply choices"
  );
  assert.match(
    practiceSrc,
    /isTextFormat \? "They text" : "They say"/,
    "Scenarios must label the incoming/spoken prompt clearly"
  );
  assert.match(
    practiceSrc,
    /You open the moment/,
    "Proactive initiating Turn 1 must render You open the moment instead of They say"
  );
  const proactiveSrc = read("src/modules/practice/scenariosProactive.ts");
  assert.equal(
    proactiveSrc.includes("\u2014"),
    false,
    "Proactive scenarios must not contain em dashes"
  );
  const proactiveIds = [
    "asking-for-more-closeness",
    "naming-what-feels-good",
    "asking-for-help-text",
    "proactive-weekend-bandwidth",
    "where-we-stand-text",
    "reconnecting-after-drift",
    "specific-appreciation",
    "advocating-for-growth",
  ];
  for (const id of proactiveIds) {
    assert.ok(proactiveSrc.includes(`id: "${id}"`), `Missing proactive scenario ${id}`);
  }
  const catalogSrc = read("src/modules/practice/scenarioCatalog.ts");
  assert.match(catalogSrc, /chunk: "proactive"/, "Proactive scenarios should lazy-load via proactive chunk");

  // Brand marks: Gentle Stream Cut across BrandMarks, BrandSpaceSwitcher, SpaceTransitionOverlay, and icons
  const brandMarksSrc = read("src/components/BrandMarks.tsx");
  assert.match(brandMarksSrc, /GentleStreamSoloMark/, "BrandMarks must export GentleStreamSoloMark");
  assert.match(brandMarksSrc, /GentleStreamPairMark/, "BrandMarks must export GentleStreamPairMark");
  assert.match(brandMarksSrc, /GENTLE_STREAM_SOLO_CUT/, "Gentle Stream Cut solo stream path must be present");
  assert.equal(exists("public/icons/icon.svg"), true, "Vector favicon public/icons/icon.svg must exist");
  const switcherSrc = read("src/components/BrandSpaceSwitcher.tsx");
  assert.match(switcherSrc, /<GentleStreamSoloMark\b/, "MyselfLogoMark must render GentleStreamSoloMark");
  assert.match(switcherSrc, /<GentleStreamPairMark\b/, "OurselvesVennMark must render GentleStreamPairMark");

  // TermTooltip must measure its actual rendered height and clamp within viewport bounds
  const tooltipSrc = read("src/components/TermTooltip.tsx");
  assert.match(tooltipSrc, /tooltipRef\.current\?\.getBoundingClientRect\(\)/, "TermTooltip must measure actual rendered height");
  assert.doesNotMatch(tooltipSrc, /rect\.top < 150/, "TermTooltip must not rely on a fixed 150px top-flip guess");
  assert.match(tooltipSrc, /Math\.min\(window\.innerHeight - tooltipHeight - margin, preferredTop\)/, "TermTooltip must clamp top within viewport");

  // Pinned buttons on cards must sit rightmost (after hover-only Edit/Delete) so they never float mid-card
  assert.match(
    connSrc2,
    /handleDeleteBookmark\(b\)[\s\S]{0,600}?handleTogglePinBookmark\(b\)/,
    "Library card Pin button must render rightmost after hover-hidden Edit/Delete"
  );
  assert.match(
    epiphaniesSrc,
    /handleDelete\(item\)[\s\S]{0,600}?handleTogglePin\(item\)/,
    "Epiphany card Pin button must render rightmost after hover-hidden Edit/Delete"
  );

  // Unified page width contract: AppShell constrains all standard rooms uniformly to max-w-[1072px] (976px inner width matching MyMori)
  assert.match(appShellSrc, /mx-auto w-full max-w-\[1072px\] px-4/, "AppShell standard canvas must use max-w-[1072px]");
  assert.match(appShellSrc, /lg:w-\[272px\]/, "Desktop sidebar must match 272px sister width");
  assert.match(read("src/lib/fontScale.ts"), /DEFAULT_FONT_SCALE: FontScaleId = "md"/, "Default font scale must be crisp 16px medium standard");
  assert.match(read("src/app/globals.css"), /html\[data-font-scale="md"\]\s*\{\s*font-size:\s*16px;/, "Default medium scale must render at exact 16px root");
  for (const rel of [
    "src/modules/connections/ConnectionsView.tsx",
    "src/modules/epiphanies/EpiphaniesView.tsx",
    "src/app/reviews/page.tsx",
    "src/modules/flashcards/FlashcardsView.tsx",
    "src/app/check-in/page.tsx",
    "src/modules/couples/components/CouplesCheckInView.tsx",
    "src/modules/couples/components/CouplesTodayView.tsx",
    "src/modules/lenses/LensDetailView.tsx",
  ]) {
    const src = read(rel);
    assert.match(src, /max-w-5xl mx-auto/, `${rel} must align to the unified max-w-5xl room width`);
  }

  // Unified standard room header & interactable rhythm (PageHeader + h-9 header controls)
  const pageHeaderSrc = read("src/components/PageHeader.tsx");
  assert.match(pageHeaderSrc, /HEADER_PRIMARY_ACTION_CLASS[\s\S]*?h-9/, "PageHeader primary actions must standardize to h-9");
  assert.match(pageHeaderSrc, /HEADER_SEGMENTED_GROUP_CLASS[\s\S]*?h-9/, "PageHeader segmented switchers must standardize to h-9");
  assert.equal(pageHeaderSrc.includes("\u2014"), false, "PageHeader.tsx must not contain em dashes");
  for (const rel of [
    "src/modules/practice/components/PracticeStudio.tsx",
    "src/modules/flashcards/FlashcardsView.tsx",
    "src/modules/wins/SmallWinsView.tsx",
    "src/modules/soft-spots/SoftSpotsView.tsx",
    "src/modules/epiphanies/EpiphaniesView.tsx",
    "src/modules/connections/ConnectionsView.tsx",
    "src/app/reviews/page.tsx",
    "src/app/analytics/page.tsx",
    "src/modules/yearbook/YearbookView.tsx",
    "src/modules/appendix/AppendixView.tsx",
    "src/app/vault/page.tsx",
    "src/app/markers/page.tsx",
    "src/modules/couples/components/CouplesTodayView.tsx",
    "src/modules/couples/components/CouplesPracticeView.tsx",
    "src/modules/couples/components/CouplesLoopsView.tsx",
    "src/modules/couples/components/CouplesAppreciationsView.tsx",
    "src/modules/couples/components/CouplesJourneyView.tsx",
  ]) {
    const src = read(rel);
    assert.match(src, /<PageHeader\b/, `${rel} must use shared PageHeader for consistent header alignment`);
  }

  // Element Theme Picker (MyMori-style Light | Dark toggle + Palette icon + 4 Elements)
  const themeSrc = read("src/lib/theme.ts");
  for (const id of ["sunlight", "starlight", "rapids", "rain", "meadow", "moss", "aether", "zephyr"]) {
    assert.ok(themeSrc.includes(`id: "${id}"`), `Missing element theme ${id}`);
  }
  assert.match(themeSrc, /LEGACY_THEME_MIGRATION/, "Legacy theme IDs must migrate seamlessly");
  const pickerSrc = read("src/components/ThemePickerPopover.tsx");
  assert.match(pickerSrc, /<Palette className="h-4 w-4"/, "Theme trigger must use the Palette icon");
  assert.match(pickerSrc, /Element palette/, "Theme popover must show Element palette picker");
  assert.match(pickerSrc, /OverlappingSwatches/, "Theme picker must display overlapping color swatches");
  assert.equal(pickerSrc.includes("\u2014"), false, "ThemePickerPopover.tsx must not contain em dashes");
  const globalsSrc = read("src/app/globals.css");
  assert.match(globalsSrc, /Fire · Starlight:/, "Fire dark theme must define subtle starlight canvas texture");
  assert.match(globalsSrc, /Water · Rain:/, "Water dark theme must define subtle rain canvas texture");
  assert.match(globalsSrc, /Earth · Moss:/, "Earth dark theme must define organic mineral grain");
  assert.match(globalsSrc, /html\[data-mood="air"\] \.theme-shell-bg[\s\S]{0,120}?background-image:\s*none;/, "Air theme must remain pure and untextured");

  // Unique minimal flat icons for all 7 LoveMyself + 4 LoveOurselves archetypes
  const archIconSrc = read("src/components/ArchetypeIcons.tsx");
  for (const slug of [
    "calm-connector",
    "self-aware-responder",
    "growing-anchor",
    "thoughtful-peacekeeper",
    "deeply-attuned",
    "careful-defender",
    "guarded-protector",
    "rooted-interdependent",
    "warm-growing-together",
    "finding-shared-rhythm",
    "gentle-rebuilding-season",
  ]) {
    assert.ok(archIconSrc.includes(`case "${slug}"`), `Missing archetype icon ${slug}`);
  }
  assert.match(read("src/components/ArchetypeGuideModal.tsx"), /<ReflectionArchetypesMap\b/, "ArchetypeGuideModal must render shared ReflectionArchetypesMap");
  assert.match(read("src/components/ReflectionArchetypesMap.tsx"), /<ArchetypeIcon\b/, "ReflectionArchetypesMap must render ArchetypeIcon");
  assert.match(read("src/modules/emotional-age/EmotionalAgeView.tsx"), /<ReflectionArchetypesMap\b/, "Emotional Maturity Map must host Reflection Archetypes");
  assert.match(read("src/modules/appendix/AppendixView.tsx"), /<ReflectionArchetypesMap\b/, "Appendix must include Reflection Archetypes reference");
  assert.match(read("src/modules/scorecard/ScorecardView.tsx"), /<ArchetypeIcon\b/, "ScorecardView must render ArchetypeIcon");
  assert.match(read("src/modules/assessment/components/AssessmentFlow.tsx"), /<ArchetypeIcon\b/, "AssessmentFlow must render ArchetypeIcon");
  assert.match(read("src/modules/couples/components/CouplesSummaryView.tsx"), /<ArchetypeIcon\b/, "CouplesSummaryView must render ArchetypeIcon");

  // MyMori sister-app scale & Summary visual polish
  const scorecardSrc = read("src/modules/scorecard/ScorecardView.tsx");
  assert.match(scorecardSrc, /sm:text-\[44px\]/, "Summary greeting must use 44px desktop scale matching MyMori");
  assert.match(scorecardSrc, /min-h-\[46px\] sm:min-h-\[44px\] w-full[\s\S]{0,240}?Practice a scenario/, "Primary Text Scenarios card must promote a full-width pill CTA");
  assert.match(scorecardSrc, /min-h-\[42px\][\s\S]{0,120}?text-\[14px\]/, "Bottom skill pills must have comfortable min-h-[42px] touch height");
  assert.match(scorecardSrc, /Saved privately on this device\./, "Summary page must include quiet sister footer");
  assert.equal(scorecardSrc.includes("\u2014"), false, "ScorecardView.tsx must not contain em dashes");
  assert.match(appShellSrc, /min-h-\[42px\][\s\S]{0,1400}?text-\[14\.5px\] sm:text-\[15px\]/, "Sidebar nav rows must use MyMori 42px height and 14.5-15px labels");
});

test("User testing priorities: secure web wipe, /live web guard, couples tombstones, JSON restore, desktop Check a Draft & Take a Breath bridge", () => {
  // 1. Complete webWipeAllData prefix sweep + sessionStorage unlock + IndexedDB clear
  const webStoreSrc = read("src/lib/webStore.ts");
  assert.match(webStoreSrc, /k\.startsWith\("lovemyself_"\)/, "webWipeAllData must prefix-sweep lovemyself_* keys");
  assert.match(webStoreSrc, /k\.startsWith\("loveourselves_"\)/, "webWipeAllData must prefix-sweep loveourselves_* keys");
  assert.match(webStoreSrc, /lovemyself_privacy_unlocked_v1/, "webWipeAllData must clear session privacy unlock flag");
  assert.match(webStoreSrc, /clearDeepArchive\(\)/, "webWipeAllData must wipe IndexedDB deep archive");

  // 2. /live web mode saves cleanly via webSaveCheckIn instead of failing on /api/check-ins
  const liveSrc = read("src/app/live/page.tsx");
  assert.match(liveSrc, /if \(isWebMode\(\)\)/, "/live saveSessionAsCheckIn must branch cleanly for web mode");
  assert.match(liveSrc, /webSaveCheckIn\(/, "/live must persist check-in via webSaveCheckIn in web mode");

  // 3. Couples sync tombstones across web and local SQLite
  const syncEventsSrc = read("src/lib/syncEvents.ts");
  for (const col of ["couples_space", "couples_appreciation", "couples_loop", "couples_reveal"]) {
    assert.ok(syncEventsSrc.includes(`"${col}"`), `SyncTombstoneCollection must include ${col}`);
  }
  const couplesStoreSrc = read("src/lib/couplesStore.ts");
  assert.match(couplesStoreSrc, /recordSyncTombstone\("couples_space"/, "deleteCouplesSpace must record tombstone");
  assert.match(couplesStoreSrc, /recordSyncTombstone\("couples_appreciation"/, "deleteCouplesAppreciation must record tombstone");
  assert.match(couplesStoreSrc, /recordSyncTombstone\("couples_loop"/, "deleteCouplesLoop must record tombstone");
  assert.match(couplesStoreSrc, /recordSyncTombstone\("couples_reveal"/, "deleteCouplesPassReveal must record tombstone");
  const syncRouteSrc = read("src/app/api/sovereignty/sync/route.ts");
  assert.match(syncRouteSrc, /couples_space:\s*\{/, "SQLite sync route must apply couples_space tombstones");
  assert.match(syncRouteSrc, /isTombstoned\("couples_reveal"/, "SQLite sync route must skip tombstoned pass reveals");

  // 4. Plain-JSON backup restore in encryptedSync.ts & Settings -> Data & Backups
  const encSyncSrc = read("src/lib/encryptedSync.ts");
  assert.match(encSyncSrc, /export async function importPlainJsonBackup\(/, "encryptedSync must export importPlainJsonBackup");
  const vaultSrc = read("src/app/vault/page.tsx");
  assert.match(vaultSrc, /Import JSON Backup/, "Settings Data & Backups must offer Import JSON Backup");

  // 5. Desktop Talk Check a Draft parity via shared DraftCheckerPanel
  const draftPanelSrc = read("src/modules/talk/DraftCheckerPanel.tsx");
  assert.match(draftPanelSrc, /export function DraftCheckerPanel\(/, "Shared DraftCheckerPanel must exist");
  assert.equal(draftPanelSrc.includes("\u2014"), false, "DraftCheckerPanel.tsx must not contain em dashes");
  const talkViewSrc = read("src/modules/talk/TalkView.tsx");
  assert.match(talkViewSrc, /<DraftCheckerPanel\b/, "Desktop TalkView must render DraftCheckerPanel");
  assert.match(talkViewSrc, /tab === "draft"/, "Desktop TalkView must honor ?tab=draft");

  // 6. Take a Breath persists preferences + offers calm closing bridges
  const breathSrc = read("src/components/PauseGroundModal.tsx");
  assert.match(breathSrc, /lovemyself_breath_prefs_v1/, "Take a Breath must persist rhythm/duration preferences");
  assert.match(breathSrc, /Check a draft →/, "Take a Breath Words step must bridge to Check a draft");
  assert.match(breathSrc, /Log how I feel →/, "Take a Breath Words step must bridge to Quick Check-in");
  assert.equal(breathSrc.includes("\u2014"), false, "PauseGroundModal.tsx must not contain em dashes");

  // 7. Light warmth, label clarity, jargon cleanup & Pass & Reveal draft privacy
  const scorecardSrc = read("src/modules/scorecard/ScorecardView.tsx");
  const firstRunSection = scorecardSrc.split("if (!evaluation)")[1]?.split("// Returning user view")[0] ?? "";
  assert.match(firstRunSection, /<GentleEchoCard\b/, "First-run Summary should show GentleEchoCard when past wins/epiphanies exist");
  assert.match(read("src/modules/epiphanies/EpiphaniesView.tsx"), /Curated Quotes/, "Epiphanies secondary tab should be labeled Curated Quotes");
  assert.doesNotMatch(read("src/modules/flashcards/deck.ts"), /\bbandwidth\b/i, "Practice Deck should avoid corporate jargon like bandwidth");
  const passRevealSrc = read("src/modules/couples/components/PassRevealCard.tsx");
  assert.match(passRevealSrc, /enabled:\s*stage === "partner_a"/, "Pass & Reveal auto-draft should only persist while Partner A is typing");
  assert.match(passRevealSrc, /handleSealA[\s\S]{0,200}?revealDraft\.clearNow\(\)/, "Pass & Reveal must clear plaintext draft immediately when Partner A seals their answer");
});

test("Public launch anti-abuse, legal pages, crisis help & OG preview", () => {
  // 1. /api/sync/vault anti-abuse hardening
  const syncVaultSrc = read("src/app/api/sync/vault/route.ts");
  assert.match(syncVaultSrc, /MAX_VAULT_BYTES = 768 \* 1024/, "Sync vault payload cap should be bounded to 768 KB");
  assert.match(syncVaultSrc, /consumeRateLimit\(`new:ip:/, "New vault creation must be rate-limited per IP");
  assert.match(syncVaultSrc, /consumeRateLimit\("new:global"/, "New vault creation must have a global circuit breaker");
  assert.match(syncVaultSrc, /SYNC_VAULT_DISABLED/, "Sync vault must support instant kill-switch env var");
  assert.match(syncVaultSrc, /AbortSignal\.timeout\(/, "Relay proxy must enforce an upstream timeout");

  // 2. Middleware method & cross-site checks on /api/sync/vault
  const mwSrc = read("src/middleware.ts");
  assert.match(mwSrc, /webFetchSite === "cross-site"/, "Middleware must block cross-site browser requests to /api/sync/vault");
  assert.match(mwSrc, /status:\s*405/, "Middleware must reject non GET/PUT/DELETE methods on /api/sync/vault");
  assert.match(mwSrc, /X-Robots-Tag/, "Middleware must mark /api/* responses noindex");

  // 3. Plain-English /privacy & /terms pages (zero em dashes) + international crisis link
  const privacySrc = read("src/app/privacy/page.tsx");
  const termsSrc = read("src/app/terms/page.tsx");
  assert.equal(privacySrc.includes("\u2014"), false, "privacy/page.tsx must not contain em dashes");
  assert.equal(termsSrc.includes("\u2014"), false, "terms/page.tsx must not contain em dashes");
  assert.match(termsSrc, /findahelpline\.com/, "Terms page must include international crisis directory");
  assert.match(read("src/modules/talk/DraftCheckerPanel.tsx"), /findahelpline\.com/, "Draft Checker crisis & IPV safety must include findahelpline.com");
  assert.match(read("src/modules/talk/WebMobileTalkStage.tsx"), /findahelpline\.com/, "Web Talk crisis & IPV safety must include findahelpline.com");
  assert.match(read("src/components/PrivacyLockCard.tsx"), /casual screen lock/i, "PrivacyLockCard must honestly explain PIN is a casual screen lock");

  // 4. OG image preview & robots.txt
  assert.ok(fs.existsSync(path.join(ROOT, "public/og-image.jpg")), "public/og-image.jpg must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "public/robots.txt")), "public/robots.txt must exist");
  assert.match(read("src/app/layout.tsx"), /og-image\.jpg/, "Root layout metadata must reference /og-image.jpg");
});
