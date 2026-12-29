import test from "node:test";
import assert from "node:assert/strict";

const BASE_URL = process.env.MIRROR_BASE_URL || "http://127.0.0.1:3434";

const CORE_ROUTES = [
  "/",
  "/check-in",
  "/assessment",
  "/practice",
  "/flashcards",
  "/talk",
  "/wins",
  "/patterns",
  "/epiphanies",
  "/library",
  "/insights",
  "/reviews",
  "/analytics",
  "/connections",
  "/appendix",
  "/vault",
  "/us",
  "/us/today",
  "/us/check-in",
  "/us/appreciations",
  "/us/loops",
  "/us/practice",
  "/us/talk",
  "/us/journey",
];

test("Live route smoke check: every core route responds 200 without Next error boundaries", async (t) => {
  try {
    const ping = await fetch(`${BASE_URL}/api/health`, { signal: AbortSignal.timeout(2500) });
    if (!ping.ok) {
      t.skip(`Local server at ${BASE_URL} returned ${ping.status}`);
      return;
    }
  } catch {
    t.skip(`Local server not reachable at ${BASE_URL} (start with pnpm start first)`);
    return;
  }

  for (const route of CORE_ROUTES) {
    const res = await fetch(`${BASE_URL}${route}`, { signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 200, `Expected HTTP 200 for ${route}, got ${res.status}`);
    const html = await res.text();
    assert.doesNotMatch(html, /__next_error__/, `Next.js error boundary rendered on ${route}`);
    assert.doesNotMatch(html, /Application error: a client-side exception/, `Client exception on ${route}`);
  }
});
