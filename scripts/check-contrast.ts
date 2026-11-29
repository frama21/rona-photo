// Contrast guard (SRS-A11-004, doc 03 §3.3): recomputes WCAG 2.2 contrast for the token pairs the UI relies on, in both
// themes, straight from src/app/styles/tokens.css. Text pairs need 4.5:1, UI components and graphics 3:1.
import { readFileSync } from "node:fs"

/**
 * `--name: #rrggbb` declarations of a rule block (light: ":root {", dark: ":root[data-theme=\"dark\"] {").
 * @param css - The tokens.css source.
 * @param selector - The rule selector, e.g. `:root`.
 * @returns A map of token name to lowercase hex colour.
 */
export function tokensOf(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`no ${selector} block in tokens.css`)
  const block = css.slice(start, css.indexOf("\n  }", start))
  const out: Record<string, string> = {}
  for (const m of block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)) out[m[1]] = m[2].toLowerCase() // NOSONAR: one trusted repo CSS block
  return out
}

/**
 * Linearises one sRGB channel (WCAG relative luminance).
 * @param v - The channel value, 0-255.
 * @returns The linear value, 0-1.
 */
const channel = (v: number): number => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
/**
 * WCAG relative luminance of a colour.
 * @param hex - A `#rrggbb` colour.
 * @returns The luminance, 0-1.
 */
const luminance = (hex: string): number => {
  const n = Number.parseInt(hex.slice(1), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}
/**
 * WCAG contrast ratio between two colours.
 * @param a - A `#rrggbb` colour.
 * @param b - The other `#rrggbb` colour.
 * @returns The ratio, 1-21.
 */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** [foreground token, background token, minimum ratio] */
export const PAIRS: [string, string, number][] = [
  ["--fg", "--surface-1", 4.5],
  ["--fg", "--surface-2", 4.5],
  ["--fg", "--surface-3", 4.5],
  ["--fg-muted", "--surface-1", 4.5],
  ["--fg-muted", "--surface-3", 4.5],
  ["--fg-subtle", "--surface-2", 4.5],
  ["--success", "--surface-1", 4.5],
  ["--warning", "--surface-1", 4.5],
  ["--danger", "--surface-1", 4.5],
  ["--border-strong", "--surface-1", 3],
  ["--border-strong", "--surface-2", 3],
  // Danger fill: white text. The fill's own edge is not required to reach 3:1 on dark surfaces (2.84:1 on surface-1):
  // a destructive button always carries a verb label and the trash icon.
  ["--on-danger-fill", "--danger-fill", 4.5],
  ["--focus-outer", "--bg", 3],
  ...["red", "yellow", "green", "blue", "purple"].map((l): [string, string, number] => [
    `--label-${l}`,
    "--surface-1",
    3
  ]),
  // The three accents (ADR-0039): white text on the fill, strong accent as text on surface-1/2 (never on surface-3), and
  // the fill as a graphic (switch track). The logo colours (--accent-<id>) are identity marks only (selection dot,
  // progress, logo): they are not checked as graphics because on light surfaces teal is 2.4:1 and ember 3.0:1, so a
  // selection also draws a 2px --strong line and every control has a label.
  ...["ember", "teal", "blue"].flatMap((a): [string, string, number][] => [
    ["--on-accent", `--fill-${a}`, 4.5],
    [`--strong-${a}`, "--surface-1", 4.5],
    [`--strong-${a}`, "--surface-2", 4.5],
    [`--fill-${a}`, "--surface-1", 3]
  ])
]

/**
 * Failing pairs for one theme's resolved tokens, as readable strings.
 * @param tokens - The theme's resolved tokens.
 * @param theme - The theme name, used in the messages.
 * @returns One message per failing pair.
 */
export function failures(tokens: Record<string, string>, theme: string): string[] {
  const bad: string[] = []
  for (const [fg, bg, min] of PAIRS) {
    if (!tokens[fg] || !tokens[bg]) {
      bad.push(`${theme}: ${fg} or ${bg} is not a #rrggbb token`)
      continue
    }
    const ratio = contrast(tokens[fg], tokens[bg])
    if (ratio < min) bad.push(`${theme}: ${fg} on ${bg} = ${ratio.toFixed(2)} < ${min}`)
  }
  return bad
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const css = readFileSync("src/app/styles/tokens.css", "utf8")
  const light = tokensOf(css, ":root")
  const dark = { ...light, ...tokensOf(css, ':root[data-theme="dark"]') }
  const bad = [...failures(light, "light"), ...failures(dark, "dark")]
  console.log(`contrast: ${PAIRS.length * 2} pairs checked, ${bad.length} failing`)
  if (bad.length) {
    console.error("FAIL\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
