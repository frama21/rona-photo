// Production-bundle guard (SRS-ARC-010): dev-only code must not ship. Fails when a built JS file contains a marker string.
import { existsSync, readdirSync, readFileSync } from "node:fs"

/** Markers that only dev-only code emits (demo photo names and its UI copy). */
export const DEV_MARKERS = ["DEMO_", "Seed demo catalog", "Seeding "]

/** Files (by name) that contain any marker. */
export function findLeaks(files, markers = DEV_MARKERS) {
  return files.filter(({ text }) => markers.some(m => text.includes(m))).map(f => f.name)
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
}
