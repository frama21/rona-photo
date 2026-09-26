// @vitest-environment node
// Node ships Blob.arrayBuffer + CompressionStream (needed by encodePng16), and
// exifreader parses the round-tripped bytes; jsdom's Blob polyfill does not.
import { describe, it, expect } from "vitest"
import { buildExifBlock, injectPngExif, exifApp1Segment } from "@/core/codecs/exif/helpers/exif-writer.helper"
import type { ExifWriteSource } from "@/core/codecs/exif/types/exif-writer.types"
import { encodePng16 } from "@/core/codecs/encode/services/png16.service"

const FULL: ExifWriteSource = {
  exif: {
    camera: "FUJIFILM X-T5",
    lens: "XF35mmF1.4 R",
    iso: 400,
    aperture: 2.8,
    shutter: 1 / 250,
    focalLength: 35,
    dateTime: "2024-03-04T05:06:07.000Z",
    colorSpace: "sRGB",
    orientation: 6, // must NOT be written (export is already upright)
    gps: { lat: -6.2, lng: 106.8 }
  },
  metadata: { title: "Sunset", caption: "A test caption", copyright: "© 2024 Me" },
  mode: "all",
  includeLocation: true, // this fixture is the explicit opt-in case (SRS-NFR-017); see the "omits GPS by default" test below
  width: 800,
  height: 600
}

/** Builds a real PNG with the synthesised Exif eXIf chunk, then parses it back. */
async function roundTrip(
  src: ExifWriteSource
): Promise<Record<string, { value?: unknown; description?: string }>> {
  const tiff = buildExifBlock(src)
  expect(tiff).not.toBeNull()
  const png = new Uint8Array(await (await encodePng16(new Float32Array(4), 1, 1, 72)).arrayBuffer())
  const withExif = injectPngExif(png, tiff!)
  const { default: ExifReader } = await import("exifreader")
  return ExifReader.load(withExif.buffer) as unknown as Record<string, { value?: unknown; description?: string }>
}

describe("buildExifBlock", () => {
  it("produces a little-endian TIFF header", () => {
    const tiff = buildExifBlock(FULL)!
    expect(tiff[0]).toBe(0x49) // 'I'
    expect(tiff[1]).toBe(0x49) // 'I'
    expect(tiff[2] | (tiff[3] << 8)).toBe(42) // magic, LE
  })

  it("round-trips full metadata through a PNG eXIf chunk", async () => {
    const tags = await roundTrip(FULL)
    expect(tags.Model?.description).toContain("X-T5")
    expect(tags.LensModel?.description).toContain("XF35")
    expect(Number(tags.ISOSpeedRatings?.value)).toBe(400)
    expect(tags.FNumber?.description).toContain("2.8")
    expect(tags.Copyright?.description).toBe("© 2024 Me")
    expect(tags.ImageDescription?.description).toBe("A test caption")
    expect(tags.Software?.description).toBe("LUMEN")
    // GPS present, southern/eastern hemisphere from the negative lat.
    expect(tags.GPSLatitude).toBeDefined()
    expect(tags.GPSLatitudeRef?.description?.toLowerCase()).toContain("south")
    expect(tags.GPSLongitudeRef?.description?.toLowerCase()).toContain("east")
  })

  it("never writes Orientation (the export is already upright)", async () => {
    const tags = await roundTrip(FULL)
    expect(tags.Orientation).toBeUndefined()
  })

  it("copyright mode strips camera/exposure/GPS but keeps rights, even with includeLocation on", async () => {
    const tags = await roundTrip({ ...FULL, mode: "copyright" })
    expect(tags.Copyright?.description).toBe("© 2024 Me")
    expect(tags.ImageDescription?.description).toBe("A test caption")
    expect(tags.Model).toBeUndefined()
    expect(tags.FNumber).toBeUndefined()
    expect(tags.ISOSpeedRatings).toBeUndefined()
    expect(tags.GPSLatitude).toBeUndefined()
  })

  it('omits GPS by default even in "all" mode, and includes it only when includeLocation is explicitly true (SRS-NFR-017)', async () => {
    const withoutLocation = await roundTrip({ ...FULL, includeLocation: false })
    expect(withoutLocation.GPSLatitude).toBeUndefined()
    expect(withoutLocation.GPSLongitude).toBeUndefined()
    // everything else in "all" mode still comes through
    expect(withoutLocation.Model?.description).toContain("X-T5")

    const withLocation = await roundTrip({ ...FULL, includeLocation: true })
    expect(withLocation.GPSLatitude).toBeDefined()
  })

  it("returns null when there is no metadata worth writing", () => {
    expect(buildExifBlock({ exif: {}, metadata: {}, mode: "all", includeLocation: false })).toBeNull()
    expect(buildExifBlock({ exif: {}, metadata: {}, mode: "copyright", includeLocation: false })).toBeNull()
  })
})

describe("exifApp1Segment", () => {
  it("wraps a TIFF stream as an APP1 Exif segment", () => {
    const tiff = buildExifBlock(FULL)!
    const seg = exifApp1Segment(tiff)!
    expect(seg[0]).toBe(0xff)
    expect(seg[1]).toBe(0xe1) // APP1
    expect(String.fromCharCode(seg[4], seg[5], seg[6], seg[7])).toBe("Exif")
    expect(seg[8]).toBe(0) // "Exif\0\0"
    expect(seg[9]).toBe(0)
    // length field = payload + 2, big-endian
    expect((seg[2] << 8) | seg[3]).toBe(seg.length - 2)
  })

  it("refuses a block that would overflow the 16-bit APP1 length", () => {
    expect(exifApp1Segment(new Uint8Array(70_000))).toBeNull()
  })
})

describe("injectPngExif", () => {
  it("inserts an eXIf chunk right after IHDR", async () => {
    const png = new Uint8Array(await (await encodePng16(new Float32Array(4), 1, 1, 72)).arrayBuffer())
    const out = injectPngExif(png, buildExifBlock(FULL)!)
    const text = [...out].map(c => String.fromCharCode(c)).join("")
    expect(text.includes("eXIf")).toBe(true)
    // eXIf must precede IDAT.
    expect(text.indexOf("eXIf")).toBeLessThan(text.indexOf("IDAT"))
  })
})
