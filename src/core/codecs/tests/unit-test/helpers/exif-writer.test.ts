// @vitest-environment node
// Node ships Blob.arrayBuffer + CompressionStream (needed by the PNG writer), and
// exifreader parses the round-tripped bytes; jsdom's Blob polyfill does not.
import { describe, it, expect } from "vitest"
import { baselineTiffTags, buildExifBlock } from "../../../exif/helpers/exif-writer.helpers"
import type { ExifWriteSource } from "../../../exif/types/exif-writer.types"
import { createPngEncoder } from "../../../encode/services/streaming-png.service"
import { memorySink } from "../../../../storage/services/byte-sink.service"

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
  const enc = createPngEncoder(memorySink(1 << 20, "image/png"))
  await enc.begin({ width: 1, height: 1, ppi: 72, bitDepth: 8, exifTiff: tiff })
  await enc.writeRows(new Uint8Array(4), 1)
  const withExif = new Uint8Array(await (await enc.finish()).arrayBuffer())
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
    expect(tags.Software?.description).toBe("RONA")
    // GPS present, southern/eastern hemisphere from the negative lat.
    expect(tags.GPSLatitude).toBeDefined()
    expect(tags.GPSLatitudeRef?.description?.toLowerCase()).toContain("south")
    expect(tags.GPSLongitudeRef?.description?.toLowerCase()).toContain("east")
  })

  it("never writes Orientation (the export is already upright)", async () => {
    const tags = await roundTrip(FULL)
    expect(tags.Orientation).toBeUndefined()
  })

  it("copyright mode (camera info off) strips camera/exposure but keeps rights", async () => {
    const tags = await roundTrip({ ...FULL, mode: "copyright", includeLocation: false })
    expect(tags.Copyright?.description).toBe("© 2024 Me")
    expect(tags.ImageDescription?.description).toBe("A test caption")
    expect(tags.Model).toBeUndefined()
    expect(tags.FNumber).toBeUndefined()
    expect(tags.ISOSpeedRatings).toBeUndefined()
    expect(tags.GPSLatitude).toBeUndefined()
  })

  it("location is independent of camera info: copyright + GPS when only the location switch is on", async () => {
    const tags = await roundTrip({ ...FULL, mode: "copyright", includeLocation: true })
    expect(tags.Copyright?.description).toBe("© 2024 Me")
    expect(tags.Model).toBeUndefined()
    expect(tags.GPSLatitude).toBeDefined()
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

describe("baselineTiffTags", () => {
  it("carries description, copyright, camera and date for metadata mode all", () => {
    const tags = baselineTiffTags(FULL)
    expect(tags).toMatchObject({ t270: ["A test caption"], t33432: ["© 2024 Me"], t272: ["FUJIFILM X-T5"] })
    expect(tags.t306[0]).toMatch(/^2024:03:0\d \d{2}:\d{2}:07$/)
  })

  it("drops camera and date for copyright only, and describes with the title without a caption", () => {
    const tags = baselineTiffTags({
      ...FULL,
      mode: "copyright",
      metadata: { title: " Sunset ", caption: "  ", copyright: " Me " }
    })
    expect(tags).toEqual({ t270: ["Sunset"], t33432: ["Me"] })
  })

  it("writes nothing for absent values", () => {
    expect(baselineTiffTags({ ...FULL, exif: { dateTime: "not a date" }, metadata: {} })).toEqual({})
  })
})
