import { MAX_LUT_CUBE_SIZE } from "@/core/render/constants/lut.constants"
import type { ParsedLUT } from "@/core/render/types/lut.types"

/**
 * Rejects a .cube size that is missing, too large, or not backed by enough values.
 * @param size - LUT_3D_SIZE.
 * @param count - Number of values read.
 */
function validateCubeSize(size: number, count: number): void {
  if (!size || size < 2) throw new Error("Invalid .cube file: missing LUT_3D_SIZE")
  if (size > MAX_LUT_CUBE_SIZE)
    throw new Error(`Invalid .cube file: LUT_3D_SIZE ${size} exceeds the ${MAX_LUT_CUBE_SIZE} limit`)
  const expected = size * size * size * 3
  if (count < expected) {
    throw new Error(`Invalid .cube file: expected ${expected} values, got ${count}`)
  }
}

/**
 * Maps .cube values from their domain to bytes. Data order: r fastest, then g, then b — matches texture x=r, y=g, z=b.
 * @param values - The table values.
 * @param expected - Values to convert (size³ × 3).
 * @param domainMin - DOMAIN_MIN per channel.
 * @param domainMax - DOMAIN_MAX per channel.
 * @returns The byte table.
 */
function normalizeCubeValues(
  values: number[],
  expected: number,
  domainMin: number[],
  domainMax: number[]
): Uint8Array {
  const data = new Uint8Array(expected)
  const range = [0, 1, 2].map(i => domainMax[i] - domainMin[i] || 1)
  for (let i = 0; i < expected; i += 3) {
    for (let c = 0; c < 3; c++) {
      const normalized = (values[i + c] - domainMin[c]) / range[c]
      data[i + c] = Math.round(Math.min(1, Math.max(0, normalized)) * 255)
    }
  }
  return data
}

/**
 * Appends a .cube data line's first three values when they are all finite.
 * @param values - The table being built.
 * @param line - The data line.
 */
function pushTriplet(values: number[], line: string): void {
  const parts = line.split(/\s+/).map(Number)
  if (parts.length >= 3 && parts.slice(0, 3).every(n => Number.isFinite(n))) {
    values.push(parts[0], parts[1], parts[2])
  }
}

/**
 * Parses an Adobe/Resolve .cube file (3D LUTs only).
 * @param text - The .cube file's text.
 * @returns The parsed LUT.
 */
export function parseCubeLUT(text: string): ParsedLUT {
  let size = 0
  let title: string | undefined
  let domainMin = [0, 0, 0]
  let domainMax = [1, 1, 1]
  const values: number[] = []

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const upper = line.toUpperCase()
    if (upper.startsWith("TITLE")) {
      title = line.slice(5).trim().replace(/^"|"$/g, "")
    } else if (upper.startsWith("LUT_3D_SIZE")) {
      size = Number.parseInt(line.split(/\s+/)[1], 10)
    } else if (upper.startsWith("LUT_1D_SIZE")) {
      throw new Error("1D LUTs are not supported — use a 3D .cube file")
    } else if (upper.startsWith("DOMAIN_MIN")) {
      domainMin = line.split(/\s+/).slice(1, 4).map(Number)
    } else if (upper.startsWith("DOMAIN_MAX")) {
      domainMax = line.split(/\s+/).slice(1, 4).map(Number)
    } else if (/^[-\d.]/.test(line)) {
      pushTriplet(values, line)
    }
  }

  validateCubeSize(size, values.length)
  const expected = size * size * size * 3
  return { size, data: normalizeCubeValues(values, expected, domainMin, domainMax), title }
}

/**
 * The full-scale value of a .3dl integer table (10, 12 or 16 bit), from its largest entry.
 * @param maxVal - The largest value (at least 1023).
 * @returns 1023, 4095 or 65535.
 */
function integerScale(maxVal: number): number {
  if (maxVal > 4095) return 65535
  return maxVal > 1023 ? 4095 : 1023
}

/**
 * Converts .3dl rows (b fastest) to an r-fastest byte table.
 * @param values - The rows.
 * @param size - Mesh size.
 * @param scale - Full-scale value.
 * @returns The byte table.
 */
function remap3dl(values: number[][], size: number, scale: number): Uint8Array {
  const data = new Uint8Array(size * size * size * 3)
  let idx = 0
  for (let r = 0; r < size; r++) {
    for (let g = 0; g < size; g++) {
      for (let b = 0; b < size; b++) {
        const [rv, gv, bv] = values[idx++]
        const out = (b * size * size + g * size + r) * 3
        data[out] = Math.round((rv / scale) * 255)
        data[out + 1] = Math.round((gv / scale) * 255)
        data[out + 2] = Math.round((bv / scale) * 255)
      }
    }
  }
  return data
}

/**
 * Parses a basic .3dl LUT (integer table, size inferred from the mesh line).
 * @param text - The .3dl file's text.
 * @returns The parsed LUT.
 */
export function parse3dlLUT(text: string): ParsedLUT {
  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l && !l.startsWith("#") && !l.startsWith("//"))

  const values: number[][] = []
  let meshSize = 0
  for (const line of lines) {
    const parts = line.split(/\s+/).map(Number)
    if (parts.some(n => !Number.isFinite(n))) continue
    if (parts.length > 3 && meshSize === 0) {
      meshSize = parts.length // mesh definition line
      continue
    }
    if (parts.length === 3) values.push(parts)
  }
  const size = meshSize || Math.round(Math.cbrt(values.length))
  if (size > MAX_LUT_CUBE_SIZE)
    throw new Error(`Invalid .3dl file: mesh size ${size} exceeds the ${MAX_LUT_CUBE_SIZE} limit`)
  if (size < 2 || values.length < size * size * size) {
    throw new Error("Invalid .3dl file")
  }
  const maxVal = Math.max(...values.flat(), 1023)
  return { size, data: remap3dl(values, size, integerScale(maxVal)) }
}

/**
 * Parses a .cube or .3dl LUT, by file extension.
 * @param fileName - The file name.
 * @param text - The file's text.
 * @returns The parsed LUT.
 */
export function parseLUT(fileName: string, text: string): ParsedLUT {
  return fileName.toLowerCase().endsWith(".3dl") ? parse3dlLUT(text) : parseCubeLUT(text)
}
