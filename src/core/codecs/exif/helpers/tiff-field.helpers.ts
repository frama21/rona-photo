/** TIFF IFD field values, little-endian, as the EXIF writer lays them out. */

import type { RawField } from "@/core/codecs/exif/types"
import { LE } from "@/core/codecs/exif/constants"

/**
 * An ASCII field (NUL-terminated).
 * @param tag - The tag id.
 * @param value - The text.
 * @returns The field.
 */
export function ascii(tag: number, value: string): RawField {
  const bytes = new TextEncoder().encode(value)
  const payload = new Uint8Array(bytes.length + 1) // NUL terminator (counted)
  payload.set(bytes, 0)
  return { tag, type: 2, count: payload.length, payload }
}

/**
 * A SHORT field.
 * @param tag - The tag id.
 * @param values - The values.
 * @returns The field.
 */
export function shortField(tag: number, values: number[]): RawField {
  const payload = new Uint8Array(values.length * 2)
  const dv = new DataView(payload.buffer)
  values.forEach((v, i) => dv.setUint16(i * 2, v & 0xffff, LE))
  return { tag, type: 3, count: values.length, payload }
}

/**
 * A LONG field.
 * @param tag - The tag id.
 * @param values - The values.
 * @returns The field.
 */
export function longField(tag: number, values: number[]): RawField {
  const payload = new Uint8Array(values.length * 4)
  const dv = new DataView(payload.buffer)
  values.forEach((v, i) => dv.setUint32(i * 4, v >>> 0, LE))
  return { tag, type: 4, count: values.length, payload }
}

/**
 * A RATIONAL field.
 * @param tag - The tag id.
 * @param values - Numerator and denominator pairs.
 * @returns The field.
 */
export function rationalField(tag: number, values: Array<[number, number]>): RawField {
  const payload = new Uint8Array(values.length * 8)
  const dv = new DataView(payload.buffer)
  values.forEach(([n, d], i) => {
    dv.setUint32(i * 8, Math.max(0, Math.round(n)) >>> 0, LE)
    dv.setUint32(i * 8 + 4, Math.max(1, Math.round(d)) >>> 0, LE)
  })
  return { tag, type: 5, count: values.length, payload }
}

/**
 * An UNDEFINED (raw bytes) field.
 * @param tag - The tag id.
 * @param bytes - The bytes.
 * @returns The field.
 */
export function undefinedField(tag: number, bytes: Uint8Array): RawField {
  return { tag, type: 7, count: bytes.length, payload: bytes }
}

/**
 * A positive photographic quantity as a TIFF rational with a sane denominator.
 * @param value - The quantity.
 * @returns Numerator and denominator.
 */
export function toRational(value: number): [number, number] {
  if (!Number.isFinite(value) || value <= 0) return [0, 1]
  if (Number.isInteger(value)) return [value, 1]
  if (value < 1) return [1, Math.min(Math.round(1 / value), 1_000_000)]
  return [Math.round(value * 1000), 1000]
}
