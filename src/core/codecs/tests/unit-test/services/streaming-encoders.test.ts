// Node has CompressionStream, zlib and the WASM runtime; exifreader parses the files back.
import "@/test/node-env"
import { describe, expect, it, vi } from "bun:test"
import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"
import * as UTIF from "utif"
import createRonaJpeg from "../../../encode/vendor/jpeg-turbo/rona-jpeg.mjs"
import { createJpegEncoder } from "../../../encode/services/streaming-jpeg.service"
import { createPngEncoder } from "../../../encode/services/streaming-png.service"
import { createTiffEncoder } from "../../../encode/services/streaming-tiff.service"
import { iccProfileFor } from "../../../encode/services/icc-profiles.service"
import { ExportStorageError } from "../../../../storage/services/export-storage-error.service"
import { memorySink } from "../../../../storage/services/byte-sink.service"
import { buildExifBlock } from "../../../exif/helpers/exif-writer.helpers"
import type { ByteSink, EncodeMeta, StreamingEncoder } from "../../../encode/types/streaming-encoder.types"
import type { ExifWriteSource } from "../../../exif/types/exif-writer.types"

const wasm = readFileSync("src/core/codecs/encode/vendor/jpeg-turbo/rona-jpeg.wasm")
const loadJpeg = () => createRonaJpeg({ wasmBinary: wasm })

const EXIF: ExifWriteSource = {
  exif: { camera: "TEST CAM", iso: 200, dateTime: "2024-03-04T05:06:07.000Z", gps: { lat: -6.2, lng: 106.8 } },
  metadata: { copyright: "© 2026 Me", caption: "caption" },
  mode: "all",
  includeLocation: false
} as ExifWriteSource

/**
 * RGBA test pixels whose values encode position.
 * @param w - Width.
 * @param h - Height.
 * @param depth - 8 or 16.
 * @returns The pixels.
 */
function pattern(w: number, h: number, depth: 8 | 16 = 8): Uint8Array | Uint16Array {
  const px = depth === 8 ? new Uint8Array(w * h * 4) : new Uint16Array(w * h * 4)
  const max = depth === 8 ? 255 : 65535
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      px[i] = Math.round((x / Math.max(1, w - 1)) * max)
      px[i + 1] = Math.round((y / Math.max(1, h - 1)) * max)
      px[i + 2] = (x * 7 + y * 13) % max
      px[i + 3] = max
    }
  return px
}

/**
 * Encodes pixels in bands of `band` rows.
 * @param enc - The encoder.
 * @param meta - Metadata.
 * @param px - All pixels.
 * @param band - Rows per call.
 * @returns The file bytes.
 */
async function encode(enc: StreamingEncoder, meta: EncodeMeta, px: Uint8Array | Uint16Array, band: number) {
  await enc.begin(meta)
  for (let y = 0; y < meta.height; y += band) {
    const rows = Math.min(band, meta.height - y)
    await enc.writeRows(px.subarray(y * meta.width * 4, (y + rows) * meta.width * 4), rows)
  }
  return new Uint8Array(await (await enc.finish()).arrayBuffer())
}

/**
 * JPEG markers in order, with their payloads.
 * @param b - The file.
 * @returns Marker code and payload per segment up to SOS.
 */
function jpegSegments(b: Uint8Array): Array<{ m: number; data: Uint8Array }> {
  const out = []
  let o = 2
  while (o < b.length) {
    const m = b[o + 1]
    const len = (b[o + 2] << 8) | b[o + 3]
    out.push({ m, data: b.subarray(o + 4, o + 2 + len) })
    if (m === 0xda) break
    o += 2 + len
  }
  return out
}

describe("streaming JPEG (libjpeg-turbo WASM)", () => {
  it("writes JFIF density, Exif APP1 without GPS, chunked ICC APP2 and the right size", async () => {
    const icc = new Uint8Array(70_000).fill(7) // > 64 KB: must be split into two APP2 chunks
    const tiff = buildExifBlock({ ...EXIF, width: 37, height: 21 })!
    const bytes = await encode(
      createJpegEncoder(memorySink(1 << 24, "image/jpeg"), loadJpeg),
      { width: 37, height: 21, ppi: 300, bitDepth: 8, quality: 85, exifTiff: tiff, icc },
      pattern(37, 21),
      8
    )
    expect([bytes[0], bytes[1], bytes.at(-2), bytes.at(-1)]).toEqual([0xff, 0xd8, 0xff, 0xd9])
    const segs = jpegSegments(bytes)
    const app0 = segs.find(s => s.m === 0xe0)!
    expect(app0.data[7]).toBe(1) // density unit = inch
    expect((app0.data[8] << 8) | app0.data[9]).toBe(300)
    expect(
      segs.filter(s => s.m === 0xe2 && new TextDecoder().decode(s.data.subarray(0, 11)) === "ICC_PROFILE")
    ).toHaveLength(2)
    const sof = segs.find(s => s.m === 0xc0)!
    expect([(sof.data[1] << 8) | sof.data[2], (sof.data[3] << 8) | sof.data[4]]).toEqual([21, 37])
    const { default: ExifReader } = await import("exifreader")
    const tags = ExifReader.load(bytes.buffer as ArrayBuffer) as Record<string, { description?: string }>
    expect(tags.Model?.description).toBe("TEST CAM")
    expect(tags.Copyright?.description).toBe("© 2026 Me")
    expect(tags.GPSLatitude).toBeUndefined() // location omitted by default (SRS-NFR-017)
  })

  it("copyright-only mode drops camera data", async () => {
    const tiff = buildExifBlock({ ...EXIF, mode: "copyright" })!
    const bytes = await encode(
      createJpegEncoder(memorySink(1 << 24, "image/jpeg"), loadJpeg),
      { width: 8, height: 8, ppi: 72, bitDepth: 8, quality: 90, exifTiff: tiff },
      pattern(8, 8),
      8
    )
    const { default: ExifReader } = await import("exifreader")
    const tags = ExifReader.load(bytes.buffer as ArrayBuffer) as Record<string, { description?: string }>
    expect(tags.Copyright?.description).toBe("© 2026 Me")
    expect(tags.Model).toBeUndefined()
  })

  it.each([
    [1, 1, 1],
    [17, 9, 3],
    [16001, 3, 2]
  ])("encodes %i×%i in %i-row calls (odd, non-MCU-aligned sizes)", async (w, h, band) => {
    const bytes = await encode(
      createJpegEncoder(memorySink(1 << 26, "image/jpeg"), loadJpeg),
      { width: w, height: h, ppi: 0, bitDepth: 8, quality: 75 },
      pattern(w, h),
      band
    )
    const sof = jpegSegments(bytes).find(s => s.m === 0xc0)!
    expect([(sof.data[3] << 8) | sof.data[4], (sof.data[1] << 8) | sof.data[2]]).toEqual([w, h])
    expect(bytes.at(-1)).toBe(0xd9)
  })

  it("higher quality gives a larger file (1:1 libjpeg quality scale)", async () => {
    const size = async (q: number) =>
      (
        await encode(
          createJpegEncoder(memorySink(1 << 24, "image/jpeg"), loadJpeg),
          { width: 64, height: 64, ppi: 0, bitDepth: 8, quality: q },
          pattern(64, 64),
          16
        )
      ).length
    expect(await size(95)).toBeGreaterThan(await size(50))
  })
})

describe("streaming TIFF", () => {
  it.each([8, 16] as const)("round-trips %i-bit pixels exactly with ICC and text tags", async depth => {
    const w = 23
    const h = 11
    const px = pattern(w, h, depth)
    const icc = iccProfileFor("display-p3")!
    const bytes = await encode(
      createTiffEncoder(memorySink(1 << 24, "image/tiff"), 4),
      { width: w, height: h, ppi: 240, bitDepth: depth, icc, tiffText: { 33432: "© 2026 Me", 272: "TEST CAM" } },
      px,
      4
    )
    const ifd = UTIF.decode(bytes.buffer as ArrayBuffer)[0] as unknown as Record<string, number[]>
    expect([ifd.t256[0], ifd.t257[0], ifd.t258, ifd.t277[0]]).toEqual([w, h, [depth, depth, depth], 3])
    const { default: ExifReader } = await import("exifreader")
    const tags = ExifReader.load(bytes.buffer as ArrayBuffer) as Record<string, { description?: string }>
    expect(tags.Copyright?.description).toBe("© 2026 Me")
    expect(tags.Model?.description).toBe("TEST CAM")
    expect(ifd.t34675).toBeDefined() // ICC profile tag
    // Walk the strips by hand: exact samples.
    const dv = new DataView(bytes.buffer)
    const bps = depth / 8
    for (let y = 0; y < h; y++) {
      const strip = Math.floor(y / 4)
      const base = ifd.t273[strip] + (y % 4) * w * 3 * bps
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 3; c++) {
          const at = base + (x * 3 + c) * bps
          const got = depth === 8 ? bytes[at] : dv.getUint16(at, true)
          expect(got).toBe(px[(y * w + x) * 4 + c])
        }
    }
  })

  it("refuses to finish a short image", async () => {
    const enc = createTiffEncoder(memorySink(1 << 20, "image/tiff"), 4)
    await enc.begin({ width: 2, height: 4, ppi: 72, bitDepth: 8 })
    await enc.writeRows(new Uint8Array(16), 2)
    await expect(enc.finish()).rejects.toThrow(/2 of 4/)
  })
})

describe("streaming PNG", () => {
  it.each([8, 16] as const)("round-trips %i-bit pixels exactly with pHYs, iCCP and eXIf", async depth => {
    const w = 19
    const h = 13
    const px = pattern(w, h, depth)
    const bytes = await encode(
      createPngEncoder(memorySink(1 << 24, "image/png")),
      {
        width: w,
        height: h,
        ppi: 300,
        bitDepth: depth,
        icc: iccProfileFor("adobe-rgb"),
        exifTiff: buildExifBlock(EXIF)
      },
      px,
      5
    )
    const chunks: Array<{ type: string; data: Uint8Array }> = []
    for (let o = 8; o < bytes.length;) {
      const len = new DataView(bytes.buffer).getUint32(o)
      chunks.push({
        type: new TextDecoder().decode(bytes.subarray(o + 4, o + 8)),
        data: bytes.subarray(o + 8, o + 8 + len)
      })
      o += 12 + len
    }
    const types = chunks.map(c => c.type)
    expect(types.slice(0, 5)).toEqual(["IHDR", "pHYs", "iCCP", "eXIf", "IDAT"])
    expect(types.at(-1)).toBe("IEND")
    const idat = Buffer.concat(chunks.filter(c => c.type === "IDAT").map(c => c.data))
    const raw = inflateSync(idat)
    const bps = depth / 8
    const rowBytes = 1 + w * 3 * bps
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 3; c++) {
          const at = y * rowBytes + 1 + (x * 3 + c) * bps
          const got = depth === 8 ? raw[at] : (raw[at] << 8) | raw[at + 1]
          expect(got).toBe(px[(y * w + x) * 4 + c])
        }
  })
})

describe("abort and sinks", () => {
  it("abort deletes the partial file", async () => {
    let aborted = 0
    const sink: ByteSink = {
      write: async () => undefined,
      close: async () => new Blob(),
      abort: async () => void aborted++
    }
    const enc = createJpegEncoder(sink, loadJpeg)
    await enc.begin({ width: 16, height: 16, ppi: 0, bitDepth: 8, quality: 80 })
    await enc.writeRows(pattern(16, 8) as Uint8Array, 8)
    await enc.abort()
    expect(aborted).toBe(1)
    // The module is reusable after an abort.
    const again = await encode(
      createJpegEncoder(memorySink(1 << 20, "image/jpeg"), loadJpeg),
      { width: 4, height: 4, ppi: 0, bitDepth: 8, quality: 80 },
      pattern(4, 4),
      4
    )
    expect(again.at(-1)).toBe(0xd9)
  })

  it("memory sink refuses to outgrow its limit", async () => {
    const sink = memorySink(10, "application/octet-stream")
    await sink.write(new Uint8Array(8))
    await expect(sink.write(new Uint8Array(8))).rejects.toBeInstanceOf(ExportStorageError)
  })
})

describe("aborting a streaming encoder", () => {
  /** A sink that only records. */
  const sink = () => ({ write: vi.fn(async () => undefined), close: vi.fn(), abort: vi.fn(async () => undefined) })

  it("PNG: aborts the sink, writes no IEND and takes no more rows", async () => {
    const out = sink()
    const enc = createPngEncoder(out)
    await enc.begin({ width: 2, height: 4, ppi: 0, bitDepth: 8 })
    await enc.writeRows(new Uint8Array(16), 2)
    await enc.abort()
    const written = out.write.mock.calls.length
    expect(out.abort).toHaveBeenCalledTimes(1)
    expect(out.close).not.toHaveBeenCalled()
    await expect(enc.writeRows(new Uint8Array(16), 2)).rejects.toThrow("begin first")
    expect(out.write).toHaveBeenCalledTimes(written)
  })

  it("PNG and TIFF: abort before begin still releases the sink", async () => {
    for (const make of [createPngEncoder, (s: ByteSink) => createTiffEncoder(s, 4)]) {
      const out = sink()
      await make(out).abort()
      expect(out.abort).toHaveBeenCalledTimes(1)
      expect(out.write).not.toHaveBeenCalled()
    }
  })
})
