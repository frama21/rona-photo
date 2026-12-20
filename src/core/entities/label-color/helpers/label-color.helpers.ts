/**
 * Custom label colours: the maths behind the colour picker and the one check a stored hex must pass. A port of
 * `design-system/lib/color.ts`, tested against its fixtures (`color-fixtures/cases.json`). Only the canonical form
 * `#rrggbb` (lowercase) is ever stored or painted; everything else is refused.
 */
import { CANONICAL_HEX, HUE_SECTORS } from "../constants"
import type { HexColor, Hsv, Rgb } from "../types"

/**
 * Whether a value is a canonical hex colour (what a file may hold).
 * @param v - Any value.
 * @returns True only for `#rrggbb` in lowercase.
 */
export const isHexColor = (v: unknown): v is HexColor => typeof v === "string" && CANONICAL_HEX.test(v)

/**
 * A hex the user typed or pasted, as the canonical form: 3 or 6 digits, with or without `#`, any case, spaces at the
 * edges.
 * @param input - The text.
 * @returns The canonical hex, or null.
 */
export function parseHex(input: string): HexColor | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim())
  if (!m) return null
  const d = m[1].toLowerCase()
  return (d.length === 3 ? `#${d[0]}${d[0]}${d[1]}${d[1]}${d[2]}${d[2]}` : `#${d}`) as HexColor
}

/**
 * The red, green and blue bytes of a hex colour.
 * @param hex - A canonical hex.
 * @returns Each channel 0..255.
 */
export const hexToRgb = (hex: HexColor): Rgb => ({
  r: Number.parseInt(hex.slice(1, 3), 16),
  g: Number.parseInt(hex.slice(3, 5), 16),
  b: Number.parseInt(hex.slice(5, 7), 16)
})

/**
 * Clamps and rounds a channel to a byte.
 * @param n - The channel.
 * @returns A whole number 0..255.
 */
const byte = (n: number): number => Math.max(0, Math.min(255, Math.round(n)))

/**
 * The canonical hex of three channels (each rounded and clamped to 0..255).
 * @param rgb - The channels.
 * @returns The hex.
 */
export const rgbToHex = ({ r, g, b }: Rgb): HexColor =>
  `#${[r, g, b].map(n => byte(n).toString(16).padStart(2, "0")).join("")}` as HexColor

/**
 * A hex colour as hue, saturation and value.
 * @param hex - A canonical hex.
 * @returns `h` 0..360, `s` and `v` 0..1.
 */
export function hexToHsv(hex: HexColor): Hsv {
  const { r, g, b } = hexToRgb(hex)
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const d = max - Math.min(R, G, B)
  let h = 0
  if (d !== 0) {
    if (max === R) h = ((G - B) / d) % 6
    else if (max === G) h = (B - R) / d + 2
    else h = (R - G) / d + 4
    h = (h * 60 + 360) % 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

/**
 * Hue, saturation and value as a canonical hex.
 * @param hsv - `h` in degrees (any value, wrapped), `s` and `v` 0..1.
 * @returns The hex.
 */
export function hsvToHex({ h, s, v }: Hsv): HexColor {
  const hh = (((h % 360) + 360) % 360) / 60
  const c = v * s
  const x = c * (1 - Math.abs((hh % 2) - 1))
  const m = v - c
  const [r, g, b] = HUE_SECTORS[Math.min(5, Math.floor(hh))](c, x)
  return rgbToHex({ r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 })
}

/**
 * The relative luminance of a colour (WCAG 2.x).
 * @param hex - A canonical hex.
 * @returns 0 (black) to 1 (white).
 */
export function relativeLuminance(hex: HexColor): number {
  const { r, g, b } = hexToRgb(hex)
  /**
   * One channel in linear light.
   * @param n - The byte.
   * @returns The linear value 0..1.
   */
  const lin = (n: number): number => {
    const c = n / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/**
 * The WCAG contrast ratio of two colours.
 * @param a - One hex.
 * @param b - The other hex.
 * @returns 1 to 21.
 */
export function contrastRatio(a: HexColor, b: HexColor): number {
  const [x, y] = [relativeLuminance(a), relativeLuminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/**
 * Black or white, whichever reads on this colour (an icon inside a swatch).
 * @param hex - The background.
 * @returns `#000000` or `#ffffff`.
 */
export const readableOn = (hex: HexColor): "#000000" | "#ffffff" =>
  contrastRatio(hex, "#000000") >= contrastRatio(hex, "#ffffff") ? "#000000" : "#ffffff"
