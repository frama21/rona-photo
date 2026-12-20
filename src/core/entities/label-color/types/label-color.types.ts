/** A custom colour in its one stored form: `#` and six lowercase hex digits (design-system/lib/color.ts). */
export type HexColor = `#${string}`

/** The five named colour labels. */
export type PresetLabel = "red" | "yellow" | "green" | "blue" | "purple"

export interface Rgb {
  r: number
  g: number
  b: number
}

/** `h` 0..360, `s` and `v` 0..1. */
export interface Hsv {
  h: number
  s: number
  v: number
}
