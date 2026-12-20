import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "bun:test"
import {
  contrastRatio,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  isHexColor,
  parseHex,
  readableOn,
  relativeLuminance,
  rgbToHex,
  type HexColor
} from "../../../label-color"

/** The contract lives in the design system: the cases are read from there, not copied. */
const C = JSON.parse(readFileSync(join(process.cwd(), "design-system/lib/color-fixtures/cases.json"), "utf8"))
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol

describe("hex colour maths (design-system/lib/color-fixtures)", () => {
  for (const x of C.parse)
    it(`parseHex ${JSON.stringify(x.in)} (${x.why})`, () => expect(parseHex(x.in)).toBe(x.out))
  for (const x of C.canonical) it(`isHexColor ${JSON.stringify(x.in)}`, () => expect(isHexColor(x.in)).toBe(x.ok))
  for (const x of C.hsv)
    it(`hexToHsv ${x.hex}`, () => {
      const g = hexToHsv(x.hex)
      const tol = x.tol ?? 0
      expect(near(g.h, x.h, tol ? 0.5 : 0)).toBe(true)
      expect(near(g.s, x.s, tol)).toBe(true)
      expect(near(g.v, x.v, tol)).toBe(true)
    })
  for (const hex of C.roundtrip as HexColor[])
    it(`roundtrip ${hex}`, () => expect(hsvToHex(hexToHsv(hex))).toBe(hex))
  for (const x of C.contrast)
    it(`contrast ${x.a} ${x.b}`, () => expect(near(contrastRatio(x.a, x.b), x.ratio, x.tol ?? 0.001)).toBe(true))
  for (const x of C.readableOn) it(`readableOn ${x.hex}`, () => expect(readableOn(x.hex)).toBe(x.out))

  it("reads and writes the bytes, clamping what is out of range", () => {
    expect(hexToRgb("#14b8a6")).toEqual({ r: 20, g: 184, b: 166 })
    expect(rgbToHex({ r: 20, g: 184, b: 166 })).toBe("#14b8a6")
    expect(rgbToHex({ r: -5, g: 300, b: 127.6 })).toBe("#00ff80")
  })

  it("wraps the hue and covers every sector of the circle", () => {
    expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe("#ff0000")
    expect(hsvToHex({ h: -60, s: 1, v: 1 })).toBe("#ff00ff")
    const sectors = [0, 60, 120, 180, 240, 300].map(h => hsvToHex({ h, s: 1, v: 1 }))
    expect(sectors).toEqual(["#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff"])
  })

  it("puts white above black in luminance", () => {
    expect([relativeLuminance("#000000"), relativeLuminance("#ffffff")]).toEqual([0, 1])
  })
})
