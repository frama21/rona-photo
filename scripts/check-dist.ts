// Production-bundle guard (SRS-ARC-010): dev-only code must not ship. Fails when a built JS file contains a marker string.
import { existsSync, readdirSync, readFileSync } from "node:fs"

/** Markers that only dev-only code emits (demo photo names and its UI copy). */
export const DEV_MARKERS = ["DEMO_", "Seed demo catalog", "Seeding "]

/**
 * Files (by name) that contain any marker.
 * @param files - Built files with their text.
 * @param markers - Strings that only appear in dev code.
 * @returns Names of the files that leak.
 */
export function findLeaks(
  files: { name: string; text: string }[],
  markers: readonly string[] = DEV_MARKERS
): string[] {
  return files.filter(({ text }) => markers.some(m => text.includes(m))).map(f => f.name)
}

/**
 * Ways the built service worker breaks the update/cache policy (empty when it holds).
 * @param sw - The built service worker source.
 * @returns One message per broken rule.
 */
export function swProblems(sw: string): string[] {
  const out: string[] = []
  for (const need of ["rona-ai-assets", "rona-wasm", "cleanupOutdatedCaches", "SKIP_WAITING"])
    if (!sw.includes(need)) out.push(`missing ${need}`)
  if (sw.includes("clientsClaim")) out.push("claims clients on activate (would take over an open editing session)")
  if (/install[^;]{0,200}skipWaiting/.test(sw))
    out.push("skips waiting on install (applies without the controller)")
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = "dist/assets"
  const files = readdirSync(dir)
    .filter(f => f.endsWith(".js"))
    .map(name => ({ name, text: readFileSync(`${dir}/${name}`, "utf8") }))
  const leaks = findLeaks(files)
  console.log(`dev-code leak check: ${files.length} JS files, ${leaks.length} with dev markers`)
  if (leaks.length) {
    console.error("FAIL dev-only code found in production bundle:\n  " + leaks.join("\n  "))
    process.exit(1)
  }
  // Installability (PWA) is a build-output property: the dev server has no manifest, so it is checked here.
  const html = readFileSync("dist/index.html", "utf8")
  if (!html.includes('rel="manifest"') || !existsSync("dist/manifest.webmanifest")) {
    console.error("FAIL production build has no web app manifest link/file")
    process.exit(1)
  }
  // Service-worker policy (SRS-PWA-001/002/004): AI/wasm assets cached on first use, old caches cleaned, and the new
  // worker waits for the update controller instead of claiming clients (`clientsClaim`) or skipping waiting on install.
  const problems = swProblems(readFileSync("dist/sw.js", "utf8"))
  if (problems.length) {
    console.error("FAIL service worker policy:\n  " + problems.join("\n  "))
    process.exit(1)
  }
}
