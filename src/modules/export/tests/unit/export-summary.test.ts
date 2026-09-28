import { describe, it, expect } from "vitest"
import { setLocale, t } from "@/shared/i18n"
import { describeExport } from "../../helpers/export-summary.helper"
import type { ExportSettings } from "@/shared/entities/preset"

const base = {
  format: "jpeg",
  quality: 85,
  colorSpace: "srgb",
  resizeMode: "long-edge",
  resizeValue: 2048
} as ExportSettings

describe("describeExport", () => {
  it("summarises a lossy export", () => {
    expect(describeExport(base, 12, t)).toBe("JPEG · quality 85 · 2048 px long edge · sRGB · 12 photos")
  })

  it("mentions a watermark when it is on", () => {
    const withMark = { ...base, watermark: { enabled: true } } as ExportSettings
    expect(describeExport(withMark, 1, t)).toBe(
      "JPEG · quality 85 · 2048 px long edge · sRGB · watermark · 1 photo"
    )
  })

  it("uses bit depth for lossless formats, MP for megapixel resize, and singular photo", () => {
    expect(
      describeExport(
        {
          ...base,
          format: "tiff",
          bitDepth: 16,
          resizeMode: "megapixels",
          resizeValue: 1250,
          colorSpace: "adobe-rgb"
        },
        1,
        t
      )
    ).toBe("TIFF · 16-bit · 12.5 MP · Adobe RGB · 1 photo")
    expect(describeExport({ ...base, format: "png", resizeMode: "original" }, 3, t)).toBe(
      "PNG · 8-bit · original size · sRGB · 3 photos"
    )
  })

  it("speaks Indonesian", async () => {
    await setLocale("id")
    try {
      expect(describeExport(base, 12, t)).toBe("JPEG · kualitas 85 · sisi terpanjang 2048 px · sRGB · 12 foto")
    } finally {
      await setLocale("en")
    }
  })
})
