/** .cube / .3dl LUT parsing (PRD L3.2 LUT Support). */

/** Cap on LUT_3D_SIZE / mesh size (SRS-NFR-018): a real creative LUT is 17–33; 65 is generous headroom. */
export const MAX_LUT_CUBE_SIZE = 65

export interface ParsedLUT {
  size: number
  /** RGB8 data laid out [b][g][r] to match sampler3D(v.rgb) lookups. */
  data: Uint8Array
  title?: string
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
      size = parseInt(line.split(/\s+/)[1], 10)
    } else if (upper.startsWith("LUT_1D_SIZE")) {
      throw new Error("1D LUTs are not supported — use a 3D .cube file")
    } else if (upper.startsWith("DOMAIN_MIN")) {
      domainMin = line.split(/\s+/).slice(1, 4).map(Number)
    } else if (upper.startsWith("DOMAIN_MAX")) {
      domainMax = line.split(/\s+/).slice(1, 4).map(Number)
    } else if (/^[-\d.]/.test(line)) {
      const parts = line.split(/\s+/).map(Number)
      if (parts.length >= 3 && parts.slice(0, 3).every(n => Number.isFinite(n))) {
        values.push(parts[0], parts[1], parts[2])
      }
    }
  }

  if (!size || size < 2) throw new Error("Invalid .cube file: missing LUT_3D_SIZE")
  if (size > MAX_LUT_CUBE_SIZE)
    throw new Error(`Invalid .cube file: LUT_3D_SIZE ${size} exceeds the ${MAX_LUT_CUBE_SIZE} limit`)
  const expected = size * size * size * 3
  if (values.length < expected) {
    throw new Error(`Invalid .cube file: expected ${expected} values, got ${values.length}`)
  }

  const data = new Uint8Array(expected)
  const range = [0, 1, 2].map(i => domainMax[i] - domainMin[i] || 1)
  // .cube data order: r fastest, then g, then b — matches texture x=r, y=g, z=b
  for (let i = 0; i < expected; i += 3) {
    for (let c = 0; c < 3; c++) {
      const normalized = (values[i + c] - domainMin[c]) / range[c]
      data[i + c] = Math.round(Math.min(1, Math.max(0, normalized)) * 255)
    }
  }
  return { size, data, title }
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
  const scale = maxVal > 4095 ? 65535 : maxVal > 1023 ? 4095 : 1023

  // .3dl order: b fastest — remap to r-fastest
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
  return { size, data }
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
