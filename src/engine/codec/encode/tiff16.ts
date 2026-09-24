/**
 * Minimal 16-bit RGB TIFF encoder (FR-EXP-001 "TIFF 8/16-bit"). UTIF can build
 * the header + IFD but its `encodeImage` only writes 8-bit; here we mirror its
 * layout with 16-bit tags and append big-endian uint16 samples ourselves.
 *
 * SampleFormat (t339) is intentionally omitted — it defaults to 1 (unsigned
 * integer), which is exactly what we write, so no patch to UTIF's tag-type
 * table is needed.
 */
import * as UTIF from "utif"

/**
 * UTIF lays the pixel strip at a fixed offset; the header+IFD must fit under it.
 * Roomy enough for the baseline metadata tags (ImageDescription/Copyright can be
 * long) — a few spare KB is nothing against a multi-MB 16-bit image.
 */
const STRIP_OFFSET = 4096

/**
 * Quantises a 0-1 float to a 16-bit sample.
 * @param v - The float sample.
 * @returns The 16-bit sample.
 */
function to16(v: number): number {
  return Math.round(Math.min(1, Math.max(0, v)) * 65535)
}

/**
 * Encodes RGBA float pixels (bottom-up, from `readFloatRGBA`) as a 16-bit RGB
 * TIFF at `ppi`. Big-endian ('MM'), uncompressed, opaque RGB.
 * @param rgbaFloat - RGBA float pixels, bottom row first.
 * @param width - Width in pixels.
 * @param height - Height in pixels.
 * @param ppi - Resolution to record.
 * @param extraTags - Extra tags (metadata, ICC) to write.
 * @returns The TIFF file's bytes.
 */
export function encodeTiff16(
  rgbaFloat: Float32Array,
  width: number,
  height: number,
  ppi: number,
  extraTags: Record<string, Array<string | number>> = {}
): Blob {
  const idf = {
    t256: [width], // ImageWidth
    t257: [height], // ImageLength
    t258: [16, 16, 16], // BitsPerSample
    t259: [1], // Compression = none
    t262: [2], // PhotometricInterpretation = RGB
    t273: [STRIP_OFFSET], // StripOffsets
    t277: [3], // SamplesPerPixel
    t278: [height], // RowsPerStrip
    t279: [width * height * 6], // StripByteCounts (3 × uint16)
    t282: [ppi], // XResolution
    t283: [ppi], // YResolution
    t296: [2], // ResolutionUnit = inch
    t305: ["LUMEN"], // Software
    // Descriptive/rights/camera tags (ImageDescription, Copyright, Model, ...).
    // Merged last but the structural tags above are not in `extraTags`.
    ...extraTags
  }

  const prfx = new Uint8Array(UTIF.encode([idf]))
  if (prfx.length > STRIP_OFFSET) {
    // Would collide with the pixel strip — never happens for this fixed IFD,
    // but guard rather than emit a corrupt file.
    throw new Error("TIFF header exceeded strip offset")
  }

  const pixelBytes = width * height * 6
  const data = new Uint8Array(STRIP_OFFSET + pixelBytes)
  data.set(prfx, 0)

  // Big-endian uint16 RGB, row-flipped (readPixels is bottom-up).
  let o = STRIP_OFFSET
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y
    const base = srcRow * width * 4
    for (let x = 0; x < width; x++) {
      const i = base + x * 4
      const r = to16(rgbaFloat[i])
      const g = to16(rgbaFloat[i + 1])
      const b = to16(rgbaFloat[i + 2])
      data[o++] = r >> 8
      data[o++] = r & 0xff
      data[o++] = g >> 8
      data[o++] = g & 0xff
      data[o++] = b >> 8
      data[o++] = b & 0xff
    }
  }

  return new Blob([data as BufferSource], { type: "image/tiff" })
}
