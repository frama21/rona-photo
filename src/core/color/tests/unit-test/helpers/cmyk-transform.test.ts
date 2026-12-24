/** CMYK to sRGB: lookup-table profiles (lut8, lut16, lutAToB) and the plain conversion. */
import { describe, it, expect } from "bun:test"
import { cmykToRgbInPlace, iccCmykTransform, plainCmyk } from "../../../helpers/cmyk-transform.helpers"
import type { CmykTransform } from "../../../types"

type Triple = [number, number, number]

const text = (s: string) => [...s].map(c => c.charCodeAt(0))
const u16 = (v: number) => [(v >> 8) & 255, v & 255]
const u32 = (v: number) => [...u16(v >>> 16), ...u16(v & 65535)]
const fixed = (v: number) => u32(Math.round(v * 65536) >>> 0)

/** An ICC profile holding the given tags. */
function icc(tags: Record<string, number[]>, pcs = "Lab ", space = "CMYK"): Uint8Array {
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

/** The CLUT of a 2x2x2x2 grid: the PCS value of every corner, C slowest. */
const corners = (node: (c: number, m: number, y: number, k: number) => Triple) =>
  Array.from({ length: 16 }, (_, i) => node((i >> 3) & 1, (i >> 2) & 1, (i >> 1) & 1, i & 1)).flat()

/** L*a*b* of the test inks: K darkens, the others tint. */
const lab = (c: number, m: number, y: number, k: number): Triple => [
  (100 - 25 * c - 20 * m - 5 * y) * (1 - k),
  70 * m - 40 * c,
  75 * y - 45 * c
]

/** A lut8 (`bytes` 1) or lut16 (`bytes` 2) tag over PCS values already encoded as 0..1. */
function mft(bytes: 1 | 2, node: (c: number, m: number, y: number, k: number) => Triple): number[] {
  const max = bytes === 1 ? 255 : 65535
  const sample = (v: number) => (bytes === 1 ? [Math.round(v * max)] : u16(Math.round(v * max)))
  const entries = bytes === 1 ? 256 : 2
  const ramp = Array.from({ length: entries }, (_, i) => sample(i / (entries - 1))).flat()
  return [
    ...text(`mft${bytes}`),
    ...[0, 0, 0, 0, 4, 3, 2, 0],
    ...[1, 0, 0, 0, 1, 0, 0, 0, 1].flatMap(fixed),
    ...(bytes === 2 ? [...u16(entries), ...u16(entries)] : []),
    ...[0, 1, 2, 3].flatMap(() => ramp),
    ...corners(node).flatMap(sample),
    ...[0, 1, 2].flatMap(() => ramp)
  ]
}

const lut8 = mft(1, (...ink) => {
  const [L, a, b] = lab(...ink)
  return [L / 100, (a + 128) / 255, (b + 128) / 255]
})
const lut16 = mft(2, (...ink) => {
  const [L, a, b] = lab(...ink)
  return [(L * 652.8) / 65535, ((a + 128) * 256) / 65535, ((b + 128) * 256) / 65535]
})

const identity = [...text("curv"), 0, 0, 0, 0, ...u32(0)]
const gammaOne = [...text("para"), 0, 0, 0, 0, ...u16(0), 0, 0, ...fixed(1)]

/** A lutAToB tag: A curves, CLUT, M curves, matrix, B curves. */
function mab(options: { precision?: 1 | 2; matrix?: number[]; a?: boolean } = {}): number[] {
  const { precision = 2, matrix, a = true } = options
  const max = precision === 1 ? 255 : 65535
  const values = corners((...ink) => {
    const [L, av, bv] = lab(...ink)
    return [L / 100, (av + 128) / 255, (bv + 128) / 255]
  })
  const clut = [
    ...[2, 2, 2, 2],
    ...new Array<number>(12).fill(0),
    precision,
    0,
    0,
    0,
    ...values.flatMap(v => (precision === 1 ? [Math.round(v * max)] : u16(Math.round(v * max))))
  ]
  while (clut.length % 4) clut.push(0)
  const b = [...identity, ...gammaOne, ...identity]
  const m = matrix ? [...identity, ...identity, ...identity] : []
  const mat = matrix ? matrix.flatMap(fixed) : []
  const aCurves = a ? [0, 1, 2, 3].flatMap(() => identity) : []
  const atB = 32
  const atMatrix = atB + b.length
  const atM = atMatrix + mat.length
  const atClut = atM + m.length
  const atA = atClut + clut.length
  return [
    ...text("mAB "),
    ...[0, 0, 0, 0, 4, 3, 0, 0],
    ...u32(atB),
    ...u32(matrix ? atMatrix : 0),
    ...u32(matrix ? atM : 0),
    ...u32(atClut),
    ...u32(a ? atA : 0),
    ...b,
    ...mat,
    ...m,
    ...clut,
    ...aCurves
  ]
}

const run = (t: CmykTransform, ...ink: number[]): number[] => {
  const out = new Float64Array(3)
  t(Float64Array.from(ink), out)
  return [...out]
}
const close = (actual: number[], expected: number[], digits = 2) =>
  expected.forEach((v, i) => expect(actual[i]).toBeCloseTo(v, digits))

describe("iccCmykTransform", () => {
  it.each([
    ["lut8", lut8],
    ["lut16", lut16],
    ["lutAToB", mab()],
    ["lutAToB with an 8-bit CLUT and no A curves", mab({ precision: 1, a: false })]
  ])("reads %s", (_, tag) => {
    const t = iccCmykTransform(icc({ A2B0: tag }))!
    close(run(t, 0, 0, 0, 0), [1, 1, 1])
    close(run(t, 0, 0, 0, 1), [0, 0, 0])
    // L* 50 is sRGB 0.466.
    close(run(t, 0, 0, 0, 0.5), [0.466, 0.466, 0.466])
    const [r, g, b] = run(t, 1, 0, 0, 0)
    expect(r).toBeLessThan(0.1)
    expect(g).toBeGreaterThan(0.6)
    expect(b).toBeGreaterThan(0.9)
  })

  it("interpolates tetrahedrally between C, M and Y for every order of their fractions", () => {
    const t = iccCmykTransform(icc({ A2B0: lut16 }))!
    const orders = [
      [0.1, 0.5, 0.9],
      [0.9, 0.5, 0.1],
      [0.5, 0.9, 0.1],
      [0.5, 0.1, 0.9],
      [0.9, 0.1, 0.5],
      [0.1, 0.9, 0.5]
    ]
    const seen = new Set(orders.map(([c, m, y]) => run(t, c, m, y, 0.25).join()))
    expect(seen.size).toBe(6)
  })

  it("applies the matrix of a lutAToB", () => {
    const halved = mab({ matrix: [0.5, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] })
    close(run(iccCmykTransform(icc({ A2B0: halved }))!, 0, 0, 0, 0), [0.466, 0.466, 0.466])
  })

  it("reads an XYZ connection space", () => {
    const d50 = [0.9642, 1, 0.8249]
    const tag = mft(2, (...ink) => d50.map(v => (v * (1 - ink[3]) * 32768) / 65535) as Triple)
    const t = iccCmykTransform(icc({ A2B0: tag }, "XYZ "))!
    close(run(t, 0, 0, 0, 0), [1, 1, 1])
    close(run(t, 0, 0, 0, 1), [0, 0, 0])
  })

  it("uses A2B1 when there is no A2B0", () => {
    expect(iccCmykTransform(icc({ A2B1: lut8 }))).toBeDefined()
  })

  const patch = (tag: number[], at: number, ...bytes: number[]) => [
    ...tag.slice(0, at),
    ...bytes,
    ...tag.slice(at + bytes.length)
  ]
  const full = mab({ matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] })
  it.each([
    ["is not a profile", new Uint8Array(200)],
    ["is RGB", icc({ A2B0: lut8 }, "Lab ", "RGB ")],
    ["has an unknown connection space", icc({ A2B0: lut8 }, "Luv ")],
    ["has no A2B table", icc({ B2A0: lut8 })],
    ["has another tag type", icc({ A2B0: identity })],
    ["has another channel count", icc({ A2B0: patch(lut16, 8, 3) })],
    ["is a short lut", icc({ A2B0: lut16.slice(0, 40) })],
    ["has a one-point grid", icc({ A2B0: patch(lut8, 10, 1) })],
    ["has a grid past its end", icc({ A2B0: patch(lut8, 10, 200) })],
    ["has a one-entry input table", icc({ A2B0: patch(lut16, 48, 0, 1) })],
    ["has a short lutAToB", icc({ A2B0: full.slice(0, 20) })],
    ["has no CLUT", icc({ A2B0: patch(full, 24, ...u32(0)) })],
    ["has no B curves", icc({ A2B0: patch(full, 12, ...u32(0)) })],
    ["has a curve outside the tag", icc({ A2B0: patch(full, 12, ...u32(full.length)) })],
    ["has an unreadable curve", icc({ A2B0: patch(full, 32, ...text("none")) })],
    ["has a matrix outside the tag", icc({ A2B0: patch(full, 16, ...u32(full.length - 4)) })],
    ["has a CLUT outside the tag", icc({ A2B0: patch(full, 24, ...u32(full.length - 4)) })],
    [
      "has an odd CLUT precision",
      icc({ A2B0: patch(mab(), new DataView(new Uint8Array(mab()).buffer).getUint32(24) + 16, 3) })
    ]
  ])("does not understand a profile that %s", (_, profile) => {
    expect(iccCmykTransform(profile)).toBeUndefined()
  })
})

describe("plain CMYK", () => {
  it("multiplies each ink by black", () => {
    close(run(plainCmyk, 0, 0, 0, 0), [1, 1, 1])
    close(run(plainCmyk, 1, 0, 0, 0), [0, 1, 1])
    close(run(plainCmyk, 0, 0.5, 0, 0.5), [0.5, 0.25, 0.5])
  })

  it("converts samples in place to three channels", () => {
    const data = new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 128])
    const rgb = cmykToRgbInPlace(data, 255, plainCmyk)
    expect([...rgb]).toEqual([0, 255, 255, 0, 255, 255, 127, 127, 127])
    expect(rgb.buffer).toBe(data.buffer)
    expect([...cmykToRgbInPlace(new Uint16Array([0, 0, 0, 65535]), 65535, plainCmyk)]).toEqual([0, 0, 0])
  })
})
