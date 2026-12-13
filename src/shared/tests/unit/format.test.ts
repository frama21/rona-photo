import { describe, it, expect } from "vitest"
import { setLocale } from "@/shared/i18n"
import {
  formatAperture,
  formatBytes,
  formatCoordinates,
  formatFocalLength,
  formatMegapixels,
  formatNumber,
  formatRelative,
  formatShutter,
  formatSigned,
  parseCoordinates
} from "@/shared/helpers/format.helpers"

describe("parseCoordinates", () => {
  it("parses a comma-separated decimal pair", () => {
    expect(parseCoordinates("-8.409518, 115.188919")).toEqual({
      lat: -8.409518,
      lng: 115.188919
    })
  })

  it("accepts whitespace as the separator", () => {
    expect(parseCoordinates("51.5074 -0.1278")).toEqual({ lat: 51.5074, lng: -0.1278 })
  })

  it("round-trips its own display format, hemisphere suffixes and all", () => {
    const coords = { lat: -8.409518, lng: 115.188919 }
    expect(parseCoordinates(formatCoordinates(coords))).toEqual(coords)
  })

  it("reads S and W as negative regardless of the sign typed", () => {
    expect(parseCoordinates("8.4° S, 115.2° W")).toEqual({ lat: -8.4, lng: -115.2 })
  })

  it("rejects out-of-range values", () => {
    expect(parseCoordinates("91, 0")).toBeNull()
    expect(parseCoordinates("0, 181")).toBeNull()
  })

  it("rejects text that is not a usable pair", () => {
    expect(parseCoordinates("")).toBeNull()
    expect(parseCoordinates("Bali")).toBeNull()
    expect(parseCoordinates("12")).toBeNull()
    expect(parseCoordinates("1, 2, 3")).toBeNull()
  })
})

describe("formatCoordinates", () => {
  it("labels hemispheres and drops the sign", () => {
    expect(formatCoordinates({ lat: -8.409518, lng: 115.188919 })).toBe("8.409518° S, 115.188919° E")
    expect(formatCoordinates({ lat: 51.5074, lng: -0.1278 })).toBe("51.507400° N, 0.127800° W")
  })

  it("renders an em dash when there is no fix", () => {
    expect(formatCoordinates(undefined)).toBe("—")
    expect(formatCoordinates({ lat: NaN, lng: 0 })).toBe("—")
  })
})

describe("locale formatting (SRS-I18-007)", () => {
  it("uses the locale's separators for numbers, sizes and megapixels", () => {
    expect(formatNumber(1234.5, "en", 1)).toBe("1,234.5")
    expect(formatNumber(1234.5, "id", 1)).toBe("1.234,5")
    expect(formatNumber(5500, "id", 0, false)).toBe("5500")
    expect(formatBytes(2_621_440, "en")).toBe("2.5 MB")
    expect(formatBytes(2_621_440, "id")).toBe("2,5 MB")
    expect(formatMegapixels(6000, 4000, "id")).toBe("24,0 MP")
  })

  it("keeps the ASCII form without a locale (history labels) and localises with one", () => {
    expect(formatSigned(0.5, 2)).toBe("+0.50")
    expect(formatSigned(0.5, 2, "id")).toBe("+0,50")
  })

  it("formats relative time in the active language", () => {
    const now = Date.parse("2026-09-20T12:00:00Z")
    expect(formatRelative("2026-09-20T09:00:00Z", "en", now)).toBe("3 hours ago")
    expect(formatRelative("2026-09-20T09:00:00Z", "id", now)).toBe("3 jam yang lalu")
    expect(formatRelative("nope", "en", now)).toBe("—")
  })
})

describe("photographic notation is locale-free (SRS-I18-008, TC-120)", () => {
  it("reads the same in English and Indonesian, and coordinates always use a dot", async () => {
    const read = () => [
      formatAperture(2.8),
      formatShutter(1 / 250),
      formatShutter(2),
      formatFocalLength(85),
      formatCoordinates({ lat: -8.409518, lng: 115.188919 })
    ]
    await setLocale("en")
    const en = read()
    await setLocale("id")
    try {
      expect(read()).toEqual(en)
    } finally {
      await setLocale("en")
    }
    expect(en).toEqual(["ƒ/2.8", "1/250s", "2s", "85mm", "8.409518° S, 115.188919° E"])
  })
})
