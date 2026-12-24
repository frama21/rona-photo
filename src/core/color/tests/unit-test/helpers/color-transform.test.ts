/** Embedded ICC profiles and named encodings, turned into a transform to sRGB. */
import { describe, it, expect } from "bun:test"
import { P3_TO_SRGB, SRGB_D50_XYZ } from "../../../constants"
import { iccColorTransform, namedColorTransform } from "../../../helpers/color-transform.helpers"

const text = (s: string) => [...s].map(c => c.charCodeAt(0))
const u32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]
const u16 = (v: number) => [v >> 8, v & 255]
const fixed = (v: number) => u32(Math.round(v * 65536) >>> 0)

const curv = (...values: number[]) => [...text("curv"), 0, 0, 0, 0, ...u32(values.length), ...values.flatMap(u16)]
const para = (type: number, ...p: number[]) => [
  ...text("para"),
  0,
  0,
  0,
  0,
  ...u16(type),
  0,
  0,
  ...p.flatMap(fixed)
]
const xyz = (column: number) => [
  ...text("XYZ "),
  0,
  0,
  0,
  0,
  ...[0, 1, 2].flatMap(row => fixed(SRGB_D50_XYZ[row * 3 + column]))
]

/** An ICC profile holding the given tags. */
function icc(space: string, tags: Record<string, number[]>, pcs = "XYZ "): Uint8Array {
  const names = Object.keys(tags)
  let at = 132 + names.length * 12
  const table: number[] = []
  const body: number[] = []
  for (const name of names) {
    table.push(...text(name), ...u32(at), ...u32(tags[name].length))
    body.push(...tags[name])
    at += tags[name].length
  }
  const head = new Array<number>(128).fill(0)
  head.splice(16, 4, ...text(space))
  head.splice(20, 4, ...text(pcs))
  head.splice(36, 4, ...text("acsp"))
  return new Uint8Array([...head, ...u32(names.length), ...table, ...body])
}

const rgb = (curve: number[]) =>
  icc("RGB ", { rXYZ: xyz(0), gXYZ: xyz(1), bXYZ: xyz(2), rTRC: curve, gTRC: curve, bTRC: curve })

/** The first channel's curve of a profile with one tone curve. */
const curveOf = (tag: number[]) => iccColorTransform(icc("GRAY", { kTRC: tag }))?.curves[0]

describe("namedColorTransform", () => {
  it("has nothing to do for sRGB", () => {
    expect(namedColorTransform("srgb", "srgb")).toBeNull()
    expect(namedColorTransform("srgb", "bt709")).toBeNull()
  })

  it("converts other primaries and curves", () => {
    const p3 = namedColorTransform("p3", "srgb")!
    expect(p3.matrix).toBe(P3_TO_SRGB)
    expect(p3.curves[0](0.5)).toBeCloseTo(0.214, 3)
    expect(namedColorTransform("srgb", "linear")!.curves[1](0.3)).toBe(0.3)
    expect(namedColorTransform("bt2020", "gamma", 0.5)!.curves[2](0.5)).toBe(0.25)
  })

  it.each([
    ["custom", "srgb", null],
    [null, "srgb", null],
    ["srgb", "pq", null],
    ["srgb", "gamma", 0]
  ])("does not understand %s / %s", (primaries, transfer, gamma) => {
    expect(namedColorTransform(primaries, transfer, gamma)).toBeUndefined()
  })
})

describe("iccColorTransform", () => {
  it("reads a matrix profile back as the identity for sRGB colorants", () => {
    const t = iccColorTransform(rgb(curv()))!
    t.matrix!.forEach((v, i) => expect(v).toBeCloseTo(i % 4 ? 0 : 1, 3))
    expect(t.curves[0](0.4)).toBe(0.4)
  })

  it("reads gamma, table and parametric curves", () => {
    expect(curveOf(curv(512))!(0.5)).toBeCloseTo(0.25, 4)
    const table = curveOf(curv(0, 16384, 65535))!
    expect(table(0.25)).toBeCloseTo(0.125, 3)
    expect(table(2)).toBeCloseTo(1, 5)
    expect(curveOf(para(0, 2))!(0.5)).toBeCloseTo(0.25, 4)
    expect(curveOf(para(1, 2, 1, 0))!(0.5)).toBeCloseTo(0.25, 4)
    expect(curveOf(para(1, 2, 1, -0.6))!(0.5)).toBe(0)
    expect(curveOf(para(2, 2, 1, 0, 0.1))!(0.5)).toBeCloseTo(0.35, 4)
    const srgb = curveOf(para(3, 2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045))!
    expect(srgb(0.5)).toBeCloseTo(0.214, 3)
    expect(srgb(0.02)).toBeCloseTo(0.02 / 12.92, 4)
    expect(curveOf(para(4, 1, 1, 0, 0.5, 0.5, 0.1, 0.2))!(0.6)).toBeCloseTo(0.7, 4)
  })

  it.each([
    ["too short", new Uint8Array(40)],
    ["a Lab connection space", icc("GRAY", { kTRC: curv() }, "Lab ")],
    ["another colour space", icc("CMYK", {})],
    ["a lookup-table profile", icc("RGB ", { A2B0: curv() })],
    ["missing colorants", icc("RGB ", { rTRC: curv(), gTRC: curv(), bTRC: curv() })],
    ["missing curves", icc("RGB ", { rXYZ: xyz(0), gXYZ: xyz(1), bXYZ: xyz(2) })],
    ["a grey profile without a curve", icc("GRAY", {})],
    ["an unknown curve type", icc("GRAY", { kTRC: xyz(0) })],
    ["a truncated table", icc("GRAY", { kTRC: [...curv(), 0].map((v, i) => (i === 11 ? 9 : v)) })],
    ["an unknown parametric type", icc("GRAY", { kTRC: para(9, 1) })],
    ["a truncated parametric curve", icc("GRAY", { kTRC: para(4, 1) })],
    ["a zero exponent", icc("GRAY", { kTRC: para(0, 0) })]
  ])("does not understand %s", (_why, profile) => {
    expect(iccColorTransform(profile)).toBeUndefined()
  })

  it("ignores a tag that points outside the file", () => {
    const profile = icc("GRAY", { kTRC: curv() })
    new DataView(profile.buffer).setUint32(136, 100_000)
    expect(iccColorTransform(profile)).toBeUndefined()
  })
})
