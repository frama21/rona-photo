// Draws the RONA brand (ADR-0035) into docs/assets/brand: SVG masters and the PNG icon set rendered with Playwright's
// Chromium. The mark is a soft-cornered frame (the untouched original) with an ember light on its top-right corner,
// a clear gap between them (the edit). Run `bun run brand`, then `bun run icons` to copy the icons into public/.
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"

/** [frame side, light radius, gap, light inset, corner radius]. */
type Params = [number, number, number, number, number]

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const brand = join(root, "docs/assets/brand")

export const INK = "#111111"
export const EMBER = "#E5533D"
export const PAPER = "#F4F4F5"
/** [frame side, light radius, gap, light inset, corner radius] before fitting. */
export const MAIN: Params = [136, 60, 12, 0, 30]
/** The 16–31 px cut: a wider gap so the light never merges into the frame. */
export const SMALL: Params = [136, 58, 18, 0, 26]
/** Width of the wordmark's 108-unit-high viewBox (x-height 100, room for the 1.5 overshoot). */
export const WORDMARK_WIDTH = 386

/**
 * Formats a coordinate with at most two decimals.
 * @param v - The value.
 * @returns The shortest exact-to-0.01 form.
 */
const f = (v: number): string => String(Math.round(v * 100) / 100)

/**
 * The mark's geometry fitted into a centred `box` on a 256-unit canvas.
 * @param params - MAIN or SMALL.
 * @param box - Side of the fitted square.
 * @returns Frame path (three soft corners, its top-right
 *   bitten by the light plus the gap) and the light circle.
 */
export function markGeometry(params: Params, box = 204): { frame: string; cx: number; cy: number; r: number } {
  const [s0, r0, , d0] = params
  const x1 = Math.max(s0, s0 - d0 + r0)
  const y0 = Math.min(0, d0 - r0)
  const k = box / Math.max(x1, s0 - y0)
  const [s, r, gap, d, rc] = params.map(v => v * k) as Params
  const x = 128 - (x1 * k) / 2
  const y = 128 - (y0 * k + s) / 2
  const cx = x + s - d
  const cy = y + d
  const R = r + gap
  const h = Math.sqrt(R * R - d * d)
  const frame =
    `M${f(x + rc)} ${f(y)}H${f(cx - h)}A${f(R)} ${f(R)} 0 0 0 ${f(x + s)} ${f(cy + h)}` +
    `V${f(y + s - rc)}A${f(rc)} ${f(rc)} 0 0 1 ${f(x + s - rc)} ${f(y + s)}H${f(x + rc)}` +
    `A${f(rc)} ${f(rc)} 0 0 1 ${f(x)} ${f(y + s - rc)}V${f(y + rc)}A${f(rc)} ${f(rc)} 0 0 1 ${f(x + rc)} ${f(y)}Z`
  return { frame, cx: Math.round(cx * 100) / 100, cy: Math.round(cy * 100) / 100, r: Math.round(r * 100) / 100 }
}

/**
 * r, o, n, a outlines (ADR-0036): [x offset, [path, evenodd][]]. x-height 100, monoline stroke 19, round terminals
 * (capsule stems, a ball on the r's arm), rings of radius 51.5 (1.5 overshoot) for the o and the a's bowl.
 */
export const LETTERS: [number, [string, boolean][]][] = [
  [
    0,
    [
      ["M0 8.5A9.5 9.5 0 0 1 19 8.5V91.5A9.5 9.5 0 0 1 0 91.5Z", false],
      ["M0 40.5A41.5 41.5 0 0 1 41.5 -1H52V18H41.5A22.5 22.5 0 0 0 19 40.5Z", false],
      ["M42.5 8.5A9.5 9.5 0 1 1 61.5 8.5A9.5 9.5 0 1 1 42.5 8.5Z", false]
    ]
  ],
  [
    68.5,
    [
      [
        "M0 50A51.5 51.5 0 1 1 103 50A51.5 51.5 0 1 1 0 50Z M19 50A32.5 32.5 0 1 1 84 50A32.5 32.5 0 1 1 19 50Z",
        true
      ]
    ]
  ],
  [
    184.5,
    [
      ["M0 8.5A9.5 9.5 0 0 1 19 8.5V91.5A9.5 9.5 0 0 1 0 91.5Z", false],
      ["M0 39.5A40.5 40.5 0 0 1 81 39.5H62A21.5 21.5 0 0 0 19 39.5Z", false],
      ["M62 39.5H81V91.5A9.5 9.5 0 0 1 62 91.5Z", false]
    ]
  ],
  [
    278.5,
    [
      [
        "M0 50A51.5 51.5 0 1 1 103 50A51.5 51.5 0 1 1 0 50Z M19 50A32.5 32.5 0 1 1 84 50A32.5 32.5 0 1 1 19 50Z",
        true
      ],
      ["M84 8.5A9.5 9.5 0 0 1 103 8.5V91.5A9.5 9.5 0 0 1 84 91.5Z", false]
    ]
  ]
]

/**
 * An SVG document.
 * @param w - viewBox width.
 * @param h - viewBox height.
 * @param body - Inner markup.
 * @param label - Accessible name.
 * @returns The SVG source.
 */
const svg = (w: number, h: number, body: string, label: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(w)} ${f(h)}" role="img" aria-label="${label}">` +
  `<title>${label}</title>${body}</svg>\n`

/**
 * One filled path.
 * @param d - Path data.
 * @param fill - Paint.
 * @param evenodd - Use the even-odd rule (letters with counters).
 * @returns The path element.
 */
const path = (d: string, fill: string, evenodd = false): string =>
  `<path fill="${fill}"${evenodd ? ' fill-rule="evenodd"' : ""} d="${d}"/>`

/**
 * The mark's markup.
 * @param params - MAIN or SMALL.
 * @param frame - Frame paint.
 * @param light - Light paint.
 * @returns Two paths.
 */
function mark(params: Params, frame: string, light: string): string {
  const g = markGeometry(params)
  return `${path(g.frame, frame)}<circle fill="${light}" cx="${g.cx}" cy="${g.cy}" r="${g.r}"/>`
}

/**
 * The wordmark's markup, placed and scaled.
 * @param fill - Paint.
 * @param x - Left edge.
 * @param y - Cap top.
 * @param k - Scale (1 = cap height 100).
 * @returns A group of letter paths.
 */
function wordmark(fill: string, x: number, y: number, k: number): string {
  const letters = LETTERS.map(
    ([lx, parts]) => `<g transform="translate(${lx} 0)">${parts.map(([d, eo]) => path(d, fill, eo)).join("")}</g>`
  ).join("")
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(k)})">${letters}</g>`
}

/**
 * A mark on an ink tile (app icon, favicon).
 * @param params - MAIN or SMALL.
 * @param scale - Mark size on the tile.
 * @param radius - Tile corner radius (0 = full bleed, for maskable and Apple touch icons).
 * @returns Tile markup on a 256 canvas.
 */
const tile = (params: Params, scale: number, radius: number): string =>
  `<rect width="256" height="256" rx="${radius}" fill="${INK}"/>` +
  `<g transform="translate(128 128) scale(${scale}) translate(-128 -128)">${mark(params, PAPER, EMBER)}</g>`

const LOCK_K = 1.25 // horizontal lockup: x-height 125 beside the 256 mark, 62 units apart
const LOCK_W = Math.ceil(292 + (WORDMARK_WIDTH - 4) * LOCK_K + 26)
const STACK_K = 1
const STACK_W = Math.ceil((WORDMARK_WIDTH - 4) * STACK_K + 40)
const STACK_H = Math.ceil(256 + 30 + 100 * STACK_K + 26)

/**
 * Every SVG master, by file name.
 * @returns File name to SVG source.
 */
export function brandSvgs(): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [suffix, frame, light, word] of [
    ["", INK, EMBER, INK],
    ["-on-dark", PAPER, EMBER, PAPER]
  ]) {
    out[`rona-mark${suffix}.svg`] = svg(256, 256, mark(MAIN, frame, light), "RONA mark")
    out[`rona-mark-small${suffix}.svg`] = svg(256, 256, mark(SMALL, frame, light), "RONA mark")
    out[`rona-wordmark${suffix}.svg`] = svg(WORDMARK_WIDTH, 108, wordmark(word, 2, 4, 1), "RONA")
    out[`rona-logo-horizontal${suffix}.svg`] = svg(
      LOCK_W,
      256,
      mark(MAIN, frame, light) + wordmark(word, 292, 128 - 50 * LOCK_K, LOCK_K),
      "RONA"
    )
    out[`rona-logo-stacked${suffix}.svg`] = svg(
      STACK_W,
      STACK_H,
      `<g transform="translate(${f((STACK_W - 256) / 2)} 0)">${mark(MAIN, frame, light)}</g>` +
        wordmark(word, 20, 286, STACK_K),
      "RONA"
    )
  }
  out["rona-mark-mono.svg"] = svg(256, 256, mark(MAIN, "currentColor", "currentColor"), "RONA mark")
  out["rona-favicon.svg"] = svg(256, 256, tile(SMALL, 0.7, 56), "RONA")
  out["rona-app-icon.svg"] = svg(256, 256, tile(MAIN, 0.62, 56), "RONA app icon")
  out["rona-app-icon-maskable.svg"] = svg(256, 256, tile(MAIN, 0.62, 0), "RONA app icon")
  return out
}

/** [png/ file, SVG master, width, height] */
export const PNGS: [string, string, number, number][] = [
  ["icon-192.png", "rona-app-icon.svg", 192, 192],
  ["icon-512.png", "rona-app-icon.svg", 512, 512],
  ["icon-maskable-192.png", "rona-app-icon-maskable.svg", 192, 192],
  ["icon-maskable-512.png", "rona-app-icon-maskable.svg", 512, 512],
  ["apple-touch-icon-180.png", "rona-app-icon-maskable.svg", 180, 180],
  ["favicon-16.png", "rona-favicon.svg", 16, 16],
  ["favicon-32.png", "rona-favicon.svg", 32, 32],
  ["favicon-48.png", "rona-favicon.svg", 48, 48],
  ["mark-512.png", "rona-mark.svg", 512, 512],
  ["mark-on-dark-512.png", "rona-mark-on-dark.svg", 512, 512],
  ["logo-horizontal-816x192.png", "rona-logo-horizontal.svg", 816, 192],
  ["logo-horizontal-on-dark-816x192.png", "rona-logo-horizontal-on-dark.svg", 816, 192]
]

/**
 * The identity overview sheet (docs/assets/brand/brand-overview.png): lockups, icons and palette on light and dark.
 * @param svgs - The masters from brandSvgs().
 * @returns An HTML page, 1400 × 660.
 */
function overviewHtml(svgs: Record<string, string>): string {
  /**
   * @param name - Master file name.
   * @param style - Inline CSS.
   * @returns An inline image.
   */
  const img = (name: string, style: string): string =>
    `<img style="${style}" src="data:image/svg+xml;base64,${Buffer.from(svgs[name]).toString("base64")}">`
  /**
   * @param dark - Dark panel.
   * @param title - Heading.
   * @returns One half of the sheet.
   */
  const panel = (dark: boolean, title: string): string => {
    const s = dark ? "-on-dark" : ""
    const fg = dark ? PAPER : INK
    const muted = dark ? "#a8a8a8" : "#5a5a5a"
    /**
     * @param t - Caption.
     * @returns A caption block.
     */
    const label = (t: string): string => `<div style="font-size:13px;color:${muted};margin-top:8px">${t}</div>`
    /**
     * @param hex - Colour.
     * @param name - Colour name.
     * @returns A palette chip.
     */
    const swatch = (hex: string, name: string): string =>
      `<div><div style="width:120px;height:52px;border-radius:10px;background:${hex};border:1px solid #8884"></div>` +
      label(`${name}<br>${hex}`) +
      "</div>"
    const mark = img(`rona-mark${s}.svg`, "width:150px")
    const horizontal = img(`rona-logo-horizontal${s}.svg`, "height:84px")
    const stacked = img(`rona-logo-stacked${s}.svg`, "height:150px")
    const favicons = [64, 32, 16].map(px => img("rona-favicon.svg", `width:${px}px`)).join("")
    const swatches = swatch(INK, "Ink") + swatch(EMBER, "Ember") + swatch(PAPER, "Paper")
    return (
      `<section style="flex:1;padding:36px 40px;background:${dark ? "#1c1c1c" : "#f3f3f3"};color:${fg}">` +
      `<div style="font-weight:600;font-size:15px">${title}</div>` +
      `<div style="display:flex;gap:40px;align-items:center;margin-top:36px">` +
      `<div>${mark}${label("Mark")}</div>` +
      `<div>${horizontal}${label("Horizontal lockup")}</div></div>` +
      `<div style="display:flex;gap:40px;align-items:flex-end;margin-top:36px">` +
      `<div>${stacked}${label("Stacked lockup")}</div>` +
      `<div>${img("rona-app-icon.svg", "width:150px")}${label("App icon")}</div>` +
      `<div style="display:flex;gap:14px;align-items:flex-end">${favicons}</div></div>` +
      `<div style="display:flex;gap:16px;margin-top:40px">${swatches}</div></section>`
    )
  }
  return (
    `<html><body style="margin:0;font-family:system-ui,sans-serif;display:flex;width:1400px;height:660px">` +
    `${panel(false, "RONA identity")}${panel(true, "On dark")}</body></html>`
  )
}

/**
 * Renders an SVG master into a PNG of exactly w × h, contained and transparent.
 * @param page - A Chromium page.
 * @param source - SVG source.
 * @param w - Width in px.
 * @param h - Height in px.
 * @param out - Output path.
 * @returns Resolves once written.
 */
async function renderPng(page: Page, source: string, w: number, h: number, out: string): Promise<void> {
  await page.setViewportSize({ width: w, height: h })
  const sized = source.replace("<svg ", `<svg width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" `)
  await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`)
  await page.screenshot({ path: out, omitBackground: true })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { chromium } = await import("@playwright/test")
  mkdirSync(join(brand, "png"), { recursive: true })
  const svgs = brandSvgs()
  for (const [name, source] of Object.entries(svgs)) {
    writeFileSync(join(brand, name), source)
    console.log(`docs/assets/brand/${name}`)
  }
  const browser = await chromium.launch()
  const page = await browser.newPage()
  for (const [name, master, w, h] of PNGS) {
    await renderPng(page, svgs[master], w, h, join(brand, "png", name))
    console.log(`docs/assets/brand/png/${name}`)
  }
  await page.setViewportSize({ width: 1400, height: 660 })
  await page.setContent(overviewHtml(svgs))
  await page.screenshot({ path: join(brand, "brand-overview.png") })
  console.log("docs/assets/brand/brand-overview.png")
  await browser.close()
}
