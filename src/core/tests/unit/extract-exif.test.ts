// @vitest-environment node
import { describe, it, expect } from "vitest"
import { buildExifBlock } from "@/core/codecs/exif/helpers/exif-writer.helpers"
import { extractExif } from "@/core/codecs/exif/helpers/extract-exif.helpers"
import { createPngEncoder } from "@/core/codecs/encode/services/streaming-png.service"
import { memorySink } from "@/core/storage/services/byte-sink.service"

describe("extractExif (composable exifreader build)", () => {
  it("reads camera, lens, exposure and GPS from a PNG eXIf chunk", async () => {
    const tiff = buildExifBlock({
      exif: {
        camera: "FUJIFILM X-T5",
        lens: "XF35mmF1.4 R",
        iso: 400,
        aperture: 2.8,
        shutter: 1 / 250,
        focalLength: 35,
        gps: { lat: -6.2, lng: 106.8 }
      },
      metadata: {},
      mode: "all",
      includeLocation: true,
      width: 8,
      height: 6
    })!
    const enc = createPngEncoder(memorySink(1 << 20, "image/png"))
    await enc.begin({ width: 1, height: 1, ppi: 72, bitDepth: 8, exifTiff: tiff })
    await enc.writeRows(new Uint8Array(4), 1)
    const blob = await enc.finish()
    const out = await extractExif(new File([blob], "a.png", { type: "image/png" }))
    expect(out.camera).toContain("X-T5")
    expect(out.lens).toContain("XF35")
    expect(out.iso).toBe(400)
    expect(out.aperture).toBeCloseTo(2.8)
    expect(out.focalLength).toBe(35)
    expect(out.gps?.lat).toBeCloseTo(-6.2, 1)
    expect(out.gps?.lng).toBeCloseTo(106.8, 1)
  })
})
