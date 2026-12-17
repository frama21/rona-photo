// Copies the brand assets (docs/assets/brand) into public/ for the app icon, favicon and PWA manifest
// (REQ-DSN-006). SVGs are stripped of their provenance <metadata> block (~6 KB each, not needed at runtime).
// Run with `bun run icons` after the brand files change.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const brand = join(root, "docs/assets/brand")
const pub = join(root, "public")

/** [source under the brand dir, destination under public/] */
export const ASSETS = [
  ["rona-favicon.svg", "favicon.svg"],
  ["png/icon-192.png", "icon-192.png"],
  ["png/icon-512.png", "icon-512.png"],
  ["png/icon-maskable-192.png", "icon-maskable-192.png"],
  ["png/icon-maskable-512.png", "icon-maskable-512.png"],
  ["png/apple-touch-icon-180.png", "apple-touch-icon.png"],
  ["png/favicon-16.png", "favicon-16.png"],
  ["png/favicon-32.png", "favicon-32.png"],
  ["png/favicon-48.png", "favicon-48.png"]
]

/**
 * Removes `<metadata>` blocks from an SVG.
 * @param svg - The SVG source.
 * @returns The SVG without metadata.
 */
export const stripMetadata = (svg: string): string => svg.replace(/<metadata>[\s\S]*?<\/metadata>/g, "")

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(pub, { recursive: true })
  for (const [from, to] of ASSETS) {
    if (from.endsWith(".svg")) writeFileSync(join(pub, to), stripMetadata(readFileSync(join(brand, from), "utf8")))
    else copyFileSync(join(brand, from), join(pub, to))
    console.log(`public/${to}`)
  }
}
