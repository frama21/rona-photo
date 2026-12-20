import type { HexColor } from "../types"

/** The one stored form of a custom colour: `#` and six lowercase hex digits. */
export const CANONICAL_HEX = /^#[0-9a-f]{6}$/

/** The (r, g, b) fractions before the lightness offset, per 60-degree sector of the hue circle. */
export const HUE_SECTORS: readonly ((c: number, x: number) => [number, number, number])[] = [
  (c, x) => [c, x, 0],
  (c, x) => [x, c, 0],
  (c, x) => [0, c, x],
  (c, x) => [0, x, c],
  (c, x) => [x, 0, c],
  (c, x) => [c, 0, x]
]

/** Where the colour picker opens when no custom colour is chosen yet: the suite teal, so the first drag does not start on black. */
export const PICKER_START_COLOR: HexColor = "#14b8a6"

/** What a picker shows when it is given something that is not a canonical hex. */
export const PICKER_FALLBACK_COLOR: HexColor = "#000000"
