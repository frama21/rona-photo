import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { COLOR_PARAMS, LIGHT_PARAMS } from "@/shared/entities/edit-settings"
import type { ParamMeta } from "@/shared/entities/edit-settings"
import { aiSessions } from "@/core/ai/services/ai-session.service"
import {
  computeAutoEnhanceCNN,
  decodeAutoEnhanceCNNOutput
} from "../../components/ai-enhance/helpers/auto-enhance-cnn.helpers"

const PARAM_META: Record<string, ParamMeta> = { ...LIGHT_PARAMS, ...COLOR_PARAMS }
const PARAM_ORDER = [
  "exposure",
  "contrast",
  "highlights",
  "shadows",
  "whites",
  "blacks",
  "vibrance",
  "saturation",
  "temp",
  "tint"
] as const

/**
 * Minimal `OffscreenCanvas` stand-in for jsdom, which has no canvas backend.
 * `computeAutoEnhanceCNN`'s preprocessing only needs the calls to not throw and
 * to return a correctly-shaped buffer — pixel-perfect resizing is plain canvas
 * API usage, not this feature's logic, so it isn't re-verified here.
 */
class FakeOffscreenCanvas {
  constructor(
    public width: number,
    public height: number
  ) {}
  getContext() {
    return {
      putImageData: () => {},
      drawImage: () => {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4).fill(128),
        width: w,
        height: h,
        colorSpace: "srgb" as const
      })
    }
  }
}

function fakeImageData(size = 64): ImageData {
  return { data: new Uint8ClampedArray(size * size * 4).fill(100), width: size, height: size, colorSpace: "srgb" }
}

describe("decodeAutoEnhanceCNNOutput", () => {
  it("maps an all-zero vector to each field's neutral value", () => {
    const r = decodeAutoEnhanceCNNOutput(new Array(10).fill(0))
    expect(r.exposure).toBeCloseTo(0)
    expect(r.contrast).toBeCloseTo(0)
    expect(r.highlights).toBeCloseTo(0)
    expect(r.shadows).toBeCloseTo(0)
    expect(r.whites).toBeCloseTo(0)
    expect(r.blacks).toBeCloseTo(0)
    expect(r.vibrance).toBeCloseTo(0)
    expect(r.saturation).toBeCloseTo(0)
    expect(r.temp).toBeCloseTo(5500)
    expect(r.tint).toBeCloseTo(0)
  })

  it("maps +1 to the top of each field's trained range", () => {
    const r = decodeAutoEnhanceCNNOutput(new Array(10).fill(1))
    expect(r.exposure).toBeCloseTo(3)
    expect(r.contrast).toBeCloseTo(100)
    expect(r.highlights).toBeCloseTo(100)
    expect(r.temp).toBeCloseTo(20000)
    expect(r.tint).toBeCloseTo(100)
  })

  it("maps -1 to the bottom of each field's trained range", () => {
    const r = decodeAutoEnhanceCNNOutput(new Array(10).fill(-1))
    expect(r.exposure).toBeCloseTo(-3)
    expect(r.contrast).toBeCloseTo(-100)
    expect(r.temp).toBeCloseTo(2500)
    expect(r.tint).toBeCloseTo(-100)
  })

  it("clamps out-of-range raw values before scaling, matching the ±1 boundary", () => {
    const atBound = decodeAutoEnhanceCNNOutput(new Array(10).fill(1))
    const beyond = decodeAutoEnhanceCNNOutput(new Array(10).fill(5))
    expect(beyond).toEqual(atBound)

    const atLowerBound = decodeAutoEnhanceCNNOutput(new Array(10).fill(-1))
    const belowBound = decodeAutoEnhanceCNNOutput(new Array(10).fill(-7))
    expect(belowBound).toEqual(atLowerBound)
  })

  it("drops non-finite elements instead of propagating NaN/Infinity into app state", () => {
    const raw = [NaN, Infinity, -Infinity, 0.2, 0.1, -0.1, 0, 0, 0, 0]
    const r = decodeAutoEnhanceCNNOutput(raw)
    expect(r.exposure).toBeUndefined()
    expect(r.contrast).toBeUndefined()
    expect(r.highlights).toBeUndefined()
    expect(r.shadows).toBeCloseTo(0.2 * 100)
    for (const v of Object.values(r)) {
      expect(Number.isFinite(v)).toBe(true)
    }
  })

  it("keeps every field within its real slider range across random inputs", () => {
    for (let trial = 0; trial < 50; trial++) {
      const raw = PARAM_ORDER.map(() => Math.random() * 2 - 1)
      const r = decodeAutoEnhanceCNNOutput(raw)
      for (const name of PARAM_ORDER) {
        const v = (r as Record<string, number>)[name]
        const { min, max } = PARAM_META[name]
        expect(v).toBeGreaterThanOrEqual(min)
        expect(v).toBeLessThanOrEqual(max)
      }
    }
  })
})

describe("computeAutoEnhanceCNN", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal("OffscreenCanvas", FakeOffscreenCanvas)
    vi.stubGlobal("fetch", fetchMock)
    fetchMock.mockReset()
    vi.spyOn(aiSessions, "createTensor").mockResolvedValue({} as never)
    vi.spyOn(aiSessions, "loadModel").mockResolvedValue({ outputNames: ["params"] } as never)
    vi.spyOn(aiSessions, "run")
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("returns null without touching the session manager when the model isn't installed", async () => {
    fetchMock.mockResolvedValue({ ok: false })
    const result = await computeAutoEnhanceCNN(fakeImageData())
    expect(result).toBeNull()
    expect(aiSessions.loadModel).not.toHaveBeenCalled()
    expect(aiSessions.run).not.toHaveBeenCalled()
  })

  it("returns null when the availability probe itself fails (offline)", async () => {
    fetchMock.mockRejectedValue(new Error("offline"))
    const result = await computeAutoEnhanceCNN(fakeImageData())
    expect(result).toBeNull()
  })

  it("decodes the session's output into in-range Light/Color values", async () => {
    fetchMock.mockResolvedValue({ ok: true })
    const raw = new Float32Array([0.5, 0.2, -0.3, 0.1, -0.1, 0.05, 0.4, -0.2, 0.3, -0.5])
    vi.mocked(aiSessions.run).mockResolvedValue({ params: { data: raw } } as never)

    const result = await computeAutoEnhanceCNN(fakeImageData())
    expect(result).not.toBeNull()
    expect(result).toEqual(decodeAutoEnhanceCNNOutput(raw))
    for (const name of PARAM_ORDER) {
      const v = (result as Record<string, number>)[name]
      const { min, max } = PARAM_META[name]
      expect(v).toBeGreaterThanOrEqual(min)
      expect(v).toBeLessThanOrEqual(max)
    }
  })

  it("returns null (never throws) when inference fails after the model is confirmed present", async () => {
    fetchMock.mockResolvedValue({ ok: true })
    vi.mocked(aiSessions.run).mockRejectedValue(new Error("wasm crashed"))
    await expect(computeAutoEnhanceCNN(fakeImageData())).resolves.toBeNull()
  })
})
