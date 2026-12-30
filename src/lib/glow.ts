/**
 * Unclippable radial glow helpers.
 *
 * Why this exists:
 * CSS `radial-gradient(circle, ...)` defaults to `farthest-corner`, so the
 * actual box / `rounded-full` edge sits at `1 / sqrt(2) = 70.71%`. Any stop
 * past ~68% (or animated scale > 1) gets hard-clipped into a visible circular
 * or rectangular seam on dark OLED screens.
 *
 * Using `closest-side` guarantees 100% is strictly the inscribed edge of the
 * element, and ending a 4-stop ease-out curve at 94% with matching RGB alpha 0
 * guarantees zero clipping and velvety falloff on every aspect ratio.
 */
export function radialGlow(
  rgb: string,
  peakAlpha: number,
  shape: "circle" | "ellipse" = "circle"
): string {
  const p = Math.max(0, Math.min(1, peakAlpha));
  const mid = +(p * 0.42).toFixed(4);
  const tail = +(p * 0.1).toFixed(4);
  return `radial-gradient(${shape} closest-side, rgba(${rgb},${p}) 0%, rgba(${rgb},${mid}) 38%, rgba(${rgb},${tail}) 68%, rgba(${rgb},0) 94%)`;
}

/**
 * Multi-layer full-bleed atmospheric wash meant for `inset-0` surfaces.
 * Never creates an inner bounded `w-[...] h-[...]` oval whose edges can cross
 * a mobile viewport.
 */
export function atmosphericWash(
  layers: Array<{
    rgb: string;
    peakAlpha: number;
    at: string;
    size: string;
  }>
): string {
  return layers
    .map(({ rgb, peakAlpha, at, size }) => {
      const p = Math.max(0, Math.min(1, peakAlpha));
      const mid = +(p * 0.42).toFixed(4);
      const tail = +(p * 0.1).toFixed(4);
      return `radial-gradient(ellipse ${size} at ${at}, rgba(${rgb},${p}) 0%, rgba(${rgb},${mid}) 34%, rgba(${rgb},${tail}) 62%, rgba(${rgb},0) 88%)`;
    })
    .join(", ");
}
