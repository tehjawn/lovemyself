#!/usr/bin/env node
/**
 * Local-only cron / launchd helper for automated Weekly or Monthly Pattern Reviews.
 * Usage:
 *   node scripts/run-pattern-review.mjs weekly
 *   node scripts/run-pattern-review.mjs monthly
 *
 * Example macOS crontab (Sunday 8:00 PM local):
 *   0 20 * * 0 cd /path/to/mirror && node scripts/run-pattern-review.mjs weekly
 */

const periodType = process.argv[2] === "monthly" ? "monthly" : "weekly";
const port = process.env.PORT || 3434;
const url = `http://127.0.0.1:${port}/api/reviews`;

async function main() {
  console.log(`[Mirror] Triggering local ${periodType} pattern review at ${url}...`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ periodType }),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error(`[Mirror] Review failed (${res.status}):`, text);
    process.exit(1);
  }

  const data = await res.json();
  console.log(`[Mirror] Saved review (${data.review.engine}):`);
  console.log(`  Headline: ${data.review.headline}`);
  console.log(`  Period:   ${data.review.startDate} -> ${data.review.endDate}`);
}

main().catch((err) => {
  console.error("[Mirror] Make sure Mirror is running locally on 127.0.0.1:" + port, err.message);
  process.exit(1);
});
