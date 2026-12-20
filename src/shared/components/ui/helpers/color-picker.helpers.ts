import type { PointerEvent } from "react"
import { hexToHsv, parseHex, type HexColor, type Hsv } from "@/core/entities/label-color"
import { clamp } from "@/shared/helpers"
import type { SliderKey } from "../types"

/**
 * A number rounded to two decimals (keeps repeated 0.01 steps from drifting).
 * @param n - The number.
 * @returns The rounded number.
 */
const round2 = (n: number): number => Math.round(n * 100) / 100

/**
 * A 0..1 fraction as a whole percent.
 * @param n - The fraction.
 * @returns 0..100.
 */
export const percent = (n: number): number => Math.round(n * 100)

/**
 * A hex as hue, saturation and value. Grey and black have no hue, so the old hue is kept and the hue slider does not
 * jump to 0.
 * @param hex - A canonical hex.
 * @param hue - The hue shown now.
 * @returns The colour.
 */
export function fromHex(hex: HexColor, hue: number): Hsv {
  const n = hexToHsv(hex)
  return n.s === 0 || n.v === 0 ? { ...n, h: hue } : n
}

/**
 * Pointer handlers for dragging inside a box with pointer capture: the position as two fractions 0..1, and one call
 * when the drag ends (released, cancelled or lost), so there is exactly one commit per drag.
 * @param onMove - Called with x and y while pressed.
 * @param onEnd - Called once at the end.
 * @returns The handlers to spread on the box.
 */
export function dragHandlers(onMove: (x: number, y: number) => void, onEnd: () => void) {
  /**
   * Reports the pointer's place in the box.
   * @param e - The pointer event.
   */
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onMove(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1))
  }
  return {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      at(e)
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e)
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
      at(e)
      e.currentTarget.releasePointerCapture(e.pointerId)
    },
    onLostPointerCapture: onEnd
  }
}

/**
 * What a key does to the saturation and brightness area: arrows 1 % (10 % with Shift), PageUp and PageDown brightness
 * 10 %, Home and End saturation 0 and 100 %, Enter commits.
 * @param key - `KeyboardEvent.key`.
 * @param shift - Whether Shift is held.
 * @param s - Saturation now, 0..1.
 * @param v - Brightness now, 0..1.
 * @returns The new saturation and brightness, "commit", or null for a key it does not use.
 */
export function areaKey(
  key: string,
  shift: boolean,
  s: number,
  v: number
): SliderKey<{ s: number; v: number }> | null {
  const d = shift ? 0.1 : 0.01
  /**
   * A step result with both values kept inside 0..1.
   * @param ns - New saturation.
   * @param nv - New brightness.
   * @returns The step.
   */
  const to = (ns: number, nv: number) => ({ next: { s: clamp(round2(ns), 0, 1), v: clamp(round2(nv), 0, 1) } })
  switch (key) {
    case "ArrowLeft":
      return to(s - d, v)
    case "ArrowRight":
      return to(s + d, v)
    case "ArrowUp":
      return to(s, v + d)
    case "ArrowDown":
      return to(s, v - d)
    case "PageUp":
      return to(s, v + 0.1)
    case "PageDown":
      return to(s, v - 0.1)
    case "Home":
      return to(0, v)
    case "End":
      return to(1, v)
    case "Enter":
      return "commit"
    default:
      return null
  }
}

/**
 * What a key does to the hue slider: arrows 1° (10° with Shift), PageUp and PageDown 10°, Home 0, End 360, Enter
 * commits.
 * @param key - `KeyboardEvent.key`.
 * @param shift - Whether Shift is held.
 * @param h - Hue now, 0..360.
 * @returns The new hue, "commit", or null for a key it does not use.
 */
export function hueKey(key: string, shift: boolean, h: number): SliderKey<number> | null {
  const d = shift ? 10 : 1
  /**
   * A step result with the hue kept inside 0..360.
   * @param nh - New hue.
   * @returns The step.
   */
  const to = (nh: number) => ({ next: clamp(Math.round(nh), 0, 360) })
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return to(h + d)
    case "ArrowLeft":
    case "ArrowDown":
      return to(h - d)
    case "PageUp":
      return to(h + 10)
    case "PageDown":
      return to(h - 10)
    case "Home":
      return to(0)
    case "End":
      return to(360)
    case "Enter":
      return "commit"
    default:
      return null
  }
}

/**
 * Whether the typed hex is wrong. Half-typed ("#ab") is not an error; it is one when a character is not hex, there
 * are more than six digits, or Enter was pressed on it.
 * @param text - The text in the field, or null when it shows the current colour.
 * @param tried - Whether Enter was pressed on it.
 * @returns True to show the error.
 */
export function hexInvalid(text: string | null, tried: boolean): boolean {
  if (text === null || parseHex(text)) return false
  const digits = text.trim().replace(/^#/, "")
  return tried || !/^[0-9a-f]*$/i.test(digits) || digits.length > 6
}
