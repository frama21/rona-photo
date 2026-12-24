import { describe, it, expect, vi } from "bun:test"
import {
  applyMat3,
  buildHalfToFloatTable,
  buildLibRawLinearLut,
  buildLinearImage,
  cameraToWorking,
  cctAndDuv,
  compressGamut,
  createHalfEncoder,
  decodeLinearCache,
  displayKelvin,
  encodeLinearCache,
  fromHalf,
  invertMat3,
  libRawCurveCoefficients,
  libRawCurveToLinear,
  linearToDisplayRgba,
  linearRowsToHalf,
  linearToLibRawCurve,
  makeBaselineEv,
  mulMat3,
  parseRawColor,
  readMat3,
  storedTempForKelvin,
  toHalf
} from "../../../helpers"
import {
  DEFAULT_BASELINE_EV,
  IDENTITY_MAT3,
  MAKE_BASELINE_EV,
  NEW_FORMAT_BASELINE_EV,
  REC2020_TO_SRGB,
  SRGB_TO_REC2020
} from "../../../constants"
import type { LinearImage, Mat3, RawColor } from "../../../types"
import { finishPv2 } from "../../../profiles/helpers"
import { RONA_COLOR } from "../../../profiles/constants"

/** Canon EOS 550D colour data as LibRaw reports it (from a real CR2). */
const CANON_550D = {
  cam_mul: [1833, 1024, 2245, 1024],
  rgb_cam: [
    [1.87498, -0.99471, 0.11973, 0],
    [-0.23613, 1.77762, -0.5415, 0],
    [-0.02016, -0.46781, 1.48797, 0]
  ],
  cam_xyz: [
    [0.6941, -0.1164, -0.0857],
    [-0.3825, 1.1597, 0.2534],
    [-0.0416, 0.154, 0.6039],
    [0, 0, 0]
  ],
  dng_levels: { baseline_exposure: -999 }
}

const NEUTRAL: RawColor = { camToSrgb: IDENTITY_MAT3, asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }

describe("LibRaw curve", () => {
  const g = libRawCurveCoefficients(0.45, 4.5)

  it("matches dcraw's BT.709 coefficients", () => {
    expect(g[2]).toBeCloseTo(0.08124, 4)
    expect(g[3]).toBeCloseTo(0.01805, 4)
    expect(g[4]).toBeCloseTo(0.0993, 3)
  })

  it("round-trips through encode and decode", () => {
    for (const v of [0, 0.001, 0.018, 0.05, 0.18, 0.5, 1]) {
      expect(libRawCurveToLinear(linearToLibRawCurve(v, g), g)).toBeCloseTo(v, 6)
    }
  })

  it("builds a monotonic 16-bit LUT from 0 to 1", () => {
    const lut = buildLibRawLinearLut()
    expect(lut[0]).toBe(0)
    expect(lut[65535]).toBeCloseTo(1, 6)
    for (let i = 1; i < 65536; i += 97) expect(lut[i]).toBeGreaterThan(lut[i - 1])
  })
})

describe("half floats", () => {
  it("round-trips representable values exactly", () => {
    for (const v of [0, 1, -1, 0.5, 2, 65504, 2 ** -14, 2 ** -24, 0.333251953125])
      expect(fromHalf(toHalf(v))).toBe(v)
  })

  it("keeps relative error under half precision", () => {
    for (const v of [0.0001, 0.018, 0.18, 0.7, 3.3, 1234.5]) {
      expect(Math.abs(fromHalf(toHalf(v)) - v) / v).toBeLessThan(1 / 1024)
    }
  })

  it("maps overflow to infinity and NaN to zero", () => {
    expect(toHalf(1e6)).toBe(0x7c00)
    expect(fromHalf(toHalf(-1e6))).toBe(-Infinity)
    expect(toHalf(NaN)).toBe(0)
  })
})

describe("matrices", () => {
  it("inverts and multiplies", () => {
    const m: Mat3 = [2, 0, 1, 1, 3, 0, 0, 1, 4]
    const inv = invertMat3(m)!
    const id = mulMat3(m, inv)
    id.forEach((v, i) => expect(v).toBeCloseTo(IDENTITY_MAT3[i], 10))
    expect(invertMat3([1, 2, 3, 2, 4, 6, 0, 0, 1])).toBeNull()
  })

  it("Rec.2020 and sRGB matrices are inverses and keep white", () => {
    const id = mulMat3(REC2020_TO_SRGB, SRGB_TO_REC2020)
    id.forEach((v, i) => expect(v).toBeCloseTo(IDENTITY_MAT3[i], 4))
    applyMat3(SRGB_TO_REC2020, 1, 1, 1).forEach(v => expect(v).toBeCloseTo(1, 4))
  })

  it("rejects missing, non-finite, huge or zero matrices", () => {
    expect(readMat3(undefined)).toBeNull()
    expect(
      readMat3([
        [1, 2],
        [3, 4]
      ])
    ).toBeNull()
    expect(
      readMat3([
        [1, 0, 0],
        [0, NaN, 0],
        [0, 0, 1]
      ])
    ).toBeNull()
    expect(
      readMat3([
        [1e9, 0, 0],
        [0, 1, 0],
        [0, 0, 1]
      ])
    ).toBeNull()
    expect(
      readMat3([
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0]
      ])
    ).toBeNull()
    expect(readMat3(CANON_550D.rgb_cam)).toHaveLength(9)
  })
})

describe("as-shot white", () => {
  it("finds D65 at ~6500 K on the locus", () => {
    const d65 = cctAndDuv(0.95047, 1, 1.08883)!
    expect(d65.kelvin).toBeGreaterThan(6400)
    expect(d65.kelvin).toBeLessThan(6600)
    expect(Math.abs(d65.duv)).toBeLessThan(0.005)
  })

  it("reads a plausible daylight white from a real CR2", () => {
    const c = parseRawColor(CANON_550D)
    expect(c.asShotKelvin).toBeGreaterThan(3500)
    expect(c.asShotKelvin).toBeLessThan(7500)
    expect(Math.abs(c.asShotTint)).toBeLessThanOrEqual(150)
    expect(c.baselineExposure).toBe(DEFAULT_BASELINE_EV)
    // rgb_cam rows sum to ~1: camera white stays white.
    applyMat3(c.camToSrgb, 1, 1, 1).forEach(v => expect(v).toBeCloseTo(1, 2))
  })

  it("falls back safely on absent or malformed data and never throws", () => {
    for (const bad of [
      undefined,
      null,
      {},
      { cam_mul: "x", rgb_cam: 5 },
      { cam_mul: [0, 0, 0], cam_xyz: [[1]] }
    ]) {
      const c = parseRawColor(bad as never)
      expect(c.camToSrgb).toEqual(IDENTITY_MAT3)
      expect(c.asShotKelvin).toBe(5500)
      expect(c.asShotTint).toBe(0)
    }
    expect(parseRawColor({ dng_levels: { baseline_exposure: 0.5 } }).baselineExposure).toBe(
      DEFAULT_BASELINE_EV + 0.5
    )
    expect(parseRawColor({ dng_levels: { baseline_exposure: 99 } }).baselineExposure).toBe(DEFAULT_BASELINE_EV)
  })

  it("working matrix is Rec.2020 of the camera matrix", () => {
    const w = cameraToWorking(parseRawColor(CANON_550D))
    applyMat3(w, 1, 1, 1).forEach(v => expect(v).toBeCloseTo(1, 2))
  })
})

describe("Temp display (5500 = As Shot)", () => {
  it("shows the as-shot Kelvin at the reference and moves monotonically", () => {
    expect(displayKelvin(5500, 3200)).toBe(3200)
    expect(displayKelvin(6500, 3200)).toBeGreaterThan(3200)
    expect(displayKelvin(4500, 3200)).toBeLessThan(3200)
  })

  it("inverts", () => {
    for (const k of [2500, 3200, 5000, 7000])
      expect(displayKelvin(storedTempForKelvin(k, 4300), 4300)).toBeCloseTo(k, -1)
  })

  it("is the identity when the as-shot white is 5500 K", () => {
    expect(displayKelvin(7200, 5500)).toBe(7200)
  })
})

describe("gamut compression", () => {
  it("leaves in-gamut colours alone", () => {
    expect(compressGamut(0.2, 0.5, 0.9)).toEqual([0.2, 0.5, 0.9])
  })

  it("pulls negatives to zero keeping luminance and hue order", () => {
    const [r, g, b] = compressGamut(-0.1, 0.4, 0.8)
    expect(Math.min(r, g, b)).toBeCloseTo(0, 10)
    expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeCloseTo(0.2126 * -0.1 + 0.7152 * 0.4 + 0.0722 * 0.8, 10)
    expect(b).toBeGreaterThan(g)
  })
})

describe("linear images", () => {
  const lut = buildLibRawLinearLut()
  const flat = (w: number, h: number, code: number) => new Uint16Array(w * h * 3).fill(code)

  it("linearises at full size", () => {
    const img = buildLinearImage(flat(4, 2, 65535), 4, 2, 3, lut, NEUTRAL)
    expect([img.width, img.height]).toEqual([4, 2])
    expect(fromHalf(img.data[0])).toBeCloseTo(1, 3)
    expect(fromHalf(img.data[3])).toBe(1)
  })

  it("area-averages in linear light when downscaling", () => {
    // A 4x1 row of black/white pairs averages to linear 0.5, not to the encoded midpoint.
    const src = new Uint16Array([0, 0, 0, 65535, 65535, 65535, 0, 0, 0, 65535, 65535, 65535])
    const img = buildLinearImage(src, 4, 1, 3, lut, NEUTRAL, 2)
    expect([img.width, img.height]).toEqual([2, 1])
    expect(fromHalf(img.data[0])).toBeCloseTo(0.5, 3)
    expect(fromHalf(img.data[4])).toBeCloseTo(0.5, 3)
  })

  it("keeps the mean under a fractional downscale", () => {
    const img = buildLinearImage(flat(7, 5, 30000), 7, 5, 3, lut, NEUTRAL, 3)
    expect(Math.max(img.width, img.height)).toBe(3)
    for (let p = 0; p < img.width * img.height; p++) expect(fromHalf(img.data[p * 4])).toBeCloseTo(lut[30000], 3)
  })

  it("rejects impossible sizes", () => {
    expect(() => buildLinearImage(new Uint16Array(3), 0, 1, 3, lut, NEUTRAL)).toThrow()
    expect(() => buildLinearImage(new Uint16Array(3), 2, 2, 3, lut, NEUTRAL)).toThrow()
    expect(() => buildLinearImage(new Uint16Array(12), 2, 2, 4, lut, NEUTRAL)).toThrow()
  })

  it("renders the default camera profile, one stop brighter per baseline EV", () => {
    const img = buildLinearImage(flat(1, 1, 0), 1, 1, 3, lut, NEUTRAL)
    img.data.set([toHalf(0.09), toHalf(0.09), toHalf(0.09)])
    const grey = finishPv2([0.09, 0.09, 0.09], RONA_COLOR, 1)
    expect(linearToDisplayRgba(img)[0]).toBe(Math.round(grey[0] * 255))
    const brighter = linearToDisplayRgba({ ...img, color: { ...NEUTRAL, baselineExposure: 1 } })
    expect(brighter[0]).toBe(Math.round(finishPv2([0.18, 0.18, 0.18], RONA_COLOR, 1)[0] * 255))
    expect(brighter[0]).toBeGreaterThan(linearToDisplayRgba(img)[0])
  })
})

describe("linear cache", () => {
  const img = buildLinearImage(
    new Uint16Array(3 * 6).fill(20000),
    3,
    2,
    3,
    buildLibRawLinearLut(),
    parseRawColor(CANON_550D)
  )

  /** A v1 file: magic, header length, JSON header, pad, raw RGBA halves. */
  const v1File = (i: LinearImage) => {
    const json = new TextEncoder().encode(JSON.stringify({ width: i.width, height: i.height, color: i.color }))
    const pad = new Uint8Array((9 + 4 + json.length) % 2)
    return new Blob([
      "RONA-LIN1",
      new Uint32Array([json.length]),
      json,
      pad,
      i.data as Uint16Array<ArrayBuffer>
    ]).arrayBuffer()
  }

  it("round-trips v2 bit-exact, with the source tag and sensor size", async () => {
    const rich = buildLinearImage(
      Uint16Array.from({ length: 5 * 4 * 3 }, (_, i) => (i * 2749) & 0xffff),
      5,
      4,
      3,
      buildLibRawLinearLut(),
      parseRawColor(CANON_550D)
    )
    const back = (await decodeLinearCache(
      await (await encodeLinearCache(rich, { source: "half", fullW: 5202, fullH: 3464 })).arrayBuffer()
    ))!
    expect(back.width).toBe(5)
    expect(back.height).toBe(4)
    expect([...back.data]).toEqual([...rich.data])
    expect(back.source).toBe("half")
    expect([back.fullW, back.fullH]).toEqual([5202, 3464])
    expect(back.color.asShotKelvin).toBe(rich.color.asShotKelvin)
    back.color.camToSrgb.forEach((v, i) => expect(v).toBeCloseTo(rich.color.camToSrgb[i], 10))
  })

  it("still reads the v1 cache", async () => {
    const back = (await decodeLinearCache(await v1File(img)))!
    expect([...back.data]).toEqual([...img.data])
    expect(back.source).toBeUndefined()
  })

  it("returns null for garbage, truncation, bad headers and oversize claims (never throws)", async () => {
    const good = new Uint8Array(await (await encodeLinearCache(img, { source: "ahd" })).arrayBuffer())
    expect(await decodeLinearCache(new ArrayBuffer(0))).toBeNull()
    expect(await decodeLinearCache(new TextEncoder().encode("NOTRONA").buffer)).toBeNull()
    expect(await decodeLinearCache(good.slice(0, good.length - 4).buffer)).toBeNull()
    expect(await decodeLinearCache((await v1File(img)).slice(0, 60))).toBeNull()
    for (const magic of ["RONA-LIN1", "RONALIN2"]) {
      const header = (h: object) => {
        const json = new TextEncoder().encode(JSON.stringify(h))
        return new Blob([magic, new Uint32Array([json.length]), json]).arrayBuffer()
      }
      expect(await decodeLinearCache(await header({ width: 1e9, height: 1, color: img.color }))).toBeNull()
      expect(
        await decodeLinearCache(await header({ width: 1, height: 1, color: { ...img.color, asShotKelvin: -1 } }))
      ).toBeNull()
      expect(await decodeLinearCache(await header({ width: 1, height: 1 }))).toBeNull()
    }
    const huge = new Uint8Array(good)
    new DataView(huge.buffer).setUint32(8, 1e9, true)
    expect(await decodeLinearCache(huge.buffer)).toBeNull()
    for (let i = 0; i < 200; i++) {
      const fuzz = new Uint8Array(good)
      fuzz[8 + Math.floor(Math.random() * 60)] = Math.floor(Math.random() * 256)
      await expect(decodeLinearCache(fuzz.buffer)).resolves.toBeDefined()
    }
  })
})

describe("fast half conversion", () => {
  it("matches the reference encoder and decoder", () => {
    const enc = createHalfEncoder()
    const table = buildHalfToFloatTable()
    for (const v of [0, -0.5, 1e-7, 2 ** -20, 0.018, 0.5, 1, 3.7, 1000, 65504, 1e6, -1e6])
      expect(enc(v)).toBe(toHalf(v))
    // Deterministic sweep; the two may differ by one ulp on exact rounding ties (float32 vs double rounding).
    for (let i = 0; i < 2000; i++) {
      const v = ((i * 7919) % 8000) / 1000 + i / 1e7
      expect(Math.abs(enc(v) - toHalf(v))).toBeLessThanOrEqual(1)
    }
    for (const h of [0, 1, 0x3c00, 0x7bff, 0x8001]) expect(table[h]).toBe(Math.fround(fromHalf(h)))
  })
})

describe("baseline exposure: neutral global default + per-maker table", () => {
  it("the global default is neutral and every camera value comes from the table", () => {
    expect(DEFAULT_BASELINE_EV).toBe(0)
    expect(makeBaselineEv("Canon")).toBe(MAKE_BASELINE_EV.canon)
    expect(makeBaselineEv(" SONY ")).toBe(MAKE_BASELINE_EV.sony)
    expect(makeBaselineEv("Nikon")).toBe(MAKE_BASELINE_EV.nikon)
    for (const bad of ["Leica", "", "__proto__", "constructor", 42, null, undefined, {}])
      expect(makeBaselineEv(bad)).toBe(0)
    expect(parseRawColor(CANON_550D, "Canon").baselineExposure).toBe(MAKE_BASELINE_EV.canon)
    expect(parseRawColor(CANON_550D, "Sony").baselineExposure).toBe(MAKE_BASELINE_EV.sony)
    expect(parseRawColor(CANON_550D).baselineExposure).toBe(0)
  })
})

describe("baseline exposure of the newly supported RAW formats", () => {
  const ev = (make: string, name: string, model?: string) => makeBaselineEv(make, model, name)

  it("goes by maker and file format", () => {
    for (const [key, value] of Object.entries(NEW_FORMAT_BASELINE_EV)) {
      const [make, format] = key.split(" ")
      if (format !== "dc120") expect(ev(make, `IMG.${format.toUpperCase()}`)).toBe(value)
    }
    expect(ev("Canon", "crw_1234.crw", "EOS 10D")).toBe(NEW_FORMAT_BASELINE_EV["canon crw"])
  })

  it("lets a model override its format", () => {
    expect(ev("Kodak", "DC_0001.KDC", "DC120")).toBe(0)
    expect(ev("Kodak", "DC_0001.KDC", "P880 ZOOM")).toBe(NEW_FORMAT_BASELINE_EV["kodak kdc"])
  })

  it("leaves the formats RONA already opened exactly as they were", () => {
    for (const name of ["a.cr2", "a.cr3", "a.dng", "a.arw", "noextension", "crw"])
      for (const make of ["Canon", "Sony", "Kodak", "Leaf", "Epson", "Minolta"])
        expect(ev(make, name, "Some Body")).toBe(makeBaselineEv(make))
  })

  it("reaches the parsed colour", () => {
    expect(parseRawColor(CANON_550D, "Canon", "EOS 10D", "a.crw").baselineExposure).toBe(
      NEW_FORMAT_BASELINE_EV["canon crw"]
    )
  })
})

describe("half rounding and strips", () => {
  it("carries a mantissa that rounds up into the next exponent", () => {
    expect(toHalf(2 - 1e-7)).toBe(0x4000)
    expect(toHalf(-(2 - 1e-7))).toBe(0xc000)
  })

  it.each([3, 1])("converts a strip of %i-channel pixels to the same values as the whole image", colors => {
    const width = 4
    const lut = buildLibRawLinearLut()
    const src = Uint16Array.from({ length: width * 6 * colors }, (_, i) => (i * 2053) % 65536)
    const whole = buildLinearImage(src, width, 6, colors, lut, {
      camToSrgb: IDENTITY_MAT3,
      asShotKelvin: 5500,
      asShotTint: 0,
      baselineExposure: 0
    })
    const out = new Uint16Array(width * 2 * 4)
    linearRowsToHalf(src, width, colors, lut, 3, 2, out, createHalfEncoder())
    expect(out).toEqual(whole.data.slice(3 * width * 4, 5 * width * 4))
  })
})

describe("linear cache that inflates past its declared size", () => {
  it("is abandoned while inflating and reads as a miss", async () => {
    const color = { camToSrgb: IDENTITY_MAT3, asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }
    const size = 200
    const blob = await encodeLinearCache({
      kind: "linear",
      width: size,
      height: size,
      data: new Uint16Array(size * size * 4),
      color
    })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    // Shrink the declared width in place (same header length), so the body is 2× the declared pixels.
    const at = new TextDecoder("latin1").decode(bytes).indexOf('"width":200')
    bytes.set(new TextEncoder().encode('"width":100'), at)
    const cancel = vi.spyOn(ReadableStreamDefaultReader.prototype, "cancel")
    expect(await decodeLinearCache(bytes.buffer)).toBeNull()
    expect(cancel).toHaveBeenCalledTimes(1)
    cancel.mockRestore()
  })
})
