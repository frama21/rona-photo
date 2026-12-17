import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mocked } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { COLOR_PARAMS, LIGHT_PARAMS } from "../../../../entities/edit-settings/constants/defaults.constants"
import type { ParamMeta } from "../../../../entities/edit-settings/types"
import { aiSessions } from "../../../services/ai-session.service"
import { decodeAutoEnhanceCNNOutput } from "../../../helpers/auto-enhance-cnn.helpers"
import { computeAutoEnhanceCNN } from "../../../services/auto-enhance-cnn.service"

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

describe("computeAutoEnhanceCNN", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    stubGlobal("OffscreenCanvas", FakeOffscreenCanvas)
    stubGlobal("fetch", fetchMock)
    fetchMock.mockReset()
    vi.spyOn(aiSessions, "createTensor").mockResolvedValue({} as never)
    vi.spyOn(aiSessions, "loadModel").mockResolvedValue({ outputNames: ["params"] } as never)
    vi.spyOn(aiSessions, "run")
  })

  afterEach(() => {
    unstubAllGlobals()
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
    mocked(aiSessions.run).mockResolvedValue({ params: { data: raw } } as never)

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
    mocked(aiSessions.run).mockRejectedValue(new Error("wasm crashed"))
    await expect(computeAutoEnhanceCNN(fakeImageData())).resolves.toBeNull()
  })
})
