/**
 * Zero-dependency runtime detector so shared shell & client utilities can check
 * web vs. local Mac runtime without pulling in webStore.ts / storageHealth.ts.
 */
export function isWebMode(): boolean {
  return process.env.NEXT_PUBLIC_MIRROR_RUNTIME === "web";
}
