import { describe, it, expect } from "vitest"
import { formatCoordinates, parseCoordinates } from "../format"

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
