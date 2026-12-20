/** The pure parts of the colour picker: slider keys, the hex error rule, hue memory. */
import { describe, expect, it } from "bun:test"
import { areaKey, fromHex, hexInvalid, hueKey, percent } from "../../../helpers"

describe("percent", () => {
  it("rounds a fraction to a whole percent", () => {
    expect([percent(0), percent(0.456), percent(1)]).toEqual([0, 46, 100])
  })
})

describe("fromHex", () => {
  it("reads a colour as hue, saturation and value", () => {
    expect(fromHex("#00ff00", 10)).toEqual({ h: 120, s: 1, v: 1 })
  })

  it("keeps the old hue for grey and for black, which have none", () => {
    expect(fromHex("#808080", 200).h).toBe(200)
    expect(fromHex("#000000", 200)).toEqual({ h: 200, s: 0, v: 0 })
  })
})

describe("areaKey", () => {
  it("moves one percent per arrow, ten with Shift, and stays inside 0..1", () => {
    expect(areaKey("ArrowRight", false, 0.5, 0.5)).toEqual({ next: { s: 0.51, v: 0.5 } })
    expect(areaKey("ArrowLeft", true, 0.05, 0.5)).toEqual({ next: { s: 0, v: 0.5 } })
    expect(areaKey("ArrowUp", false, 0.5, 0.995)).toEqual({ next: { s: 0.5, v: 1 } })
    expect(areaKey("ArrowDown", true, 0.5, 0.5)).toEqual({ next: { s: 0.5, v: 0.4 } })
  })

  it("pages the brightness by ten percent and sends saturation to its ends", () => {
    expect(areaKey("PageUp", false, 0.5, 0.5)).toEqual({ next: { s: 0.5, v: 0.6 } })
    expect(areaKey("PageDown", true, 0.5, 0.5)).toEqual({ next: { s: 0.5, v: 0.4 } })
    expect(areaKey("Home", false, 0.5, 0.5)).toEqual({ next: { s: 0, v: 0.5 } })
    expect(areaKey("End", false, 0.5, 0.5)).toEqual({ next: { s: 1, v: 0.5 } })
  })

  it("commits on Enter and ignores every other key", () => {
    expect(areaKey("Enter", false, 0.5, 0.5)).toBe("commit")
    expect(areaKey("a", false, 0.5, 0.5)).toBeNull()
  })
})

describe("hueKey", () => {
  it("moves one degree per arrow, ten with Shift, and stays inside 0..360", () => {
    expect(hueKey("ArrowRight", false, 10)).toEqual({ next: 11 })
    expect(hueKey("ArrowUp", true, 355)).toEqual({ next: 360 })
    expect(hueKey("ArrowLeft", false, 10)).toEqual({ next: 9 })
    expect(hueKey("ArrowDown", true, 5)).toEqual({ next: 0 })
  })

  it("pages by ten degrees and jumps to the ends", () => {
    expect(hueKey("PageUp", false, 100)).toEqual({ next: 110 })
    expect(hueKey("PageDown", false, 100)).toEqual({ next: 90 })
    expect(hueKey("Home", false, 100)).toEqual({ next: 0 })
    expect(hueKey("End", false, 100)).toEqual({ next: 360 })
  })

  it("commits on Enter and ignores every other key", () => {
    expect(hueKey("Enter", false, 1)).toBe("commit")
    expect(hueKey("x", false, 1)).toBeNull()
  })
})

describe("hexInvalid", () => {
  it("is fine while nothing is typed or the text is a colour", () => {
    expect(hexInvalid(null, false)).toBe(false)
    expect(hexInvalid("#abc", false)).toBe(false)
    expect(hexInvalid(" 00FF00 ", true)).toBe(false)
  })

  it("lets a half-typed hex be until Enter is pressed on it", () => {
    expect(hexInvalid("#ab", false)).toBe(false)
    expect(hexInvalid("", false)).toBe(false)
    expect(hexInvalid("#ab", true)).toBe(true)
  })

  it("rejects a character that is not hex or more than six digits at once", () => {
    expect(hexInvalid("#12g", false)).toBe(true)
    expect(hexInvalid("1234567", false)).toBe(true)
  })
})
