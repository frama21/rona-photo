/** RenderController (SDD §6.3): the per-frame contract that used to live inside a React hook. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import type { RenderControllerDeps, RenderFrame } from "../../../types/render-controller.types"

const created: FakeRenderer[] = []
class FakeRenderer {
  backend = "webgl2" as const
  isAvailable = true
  setImage = vi.fn()
  setLUT = vi.fn()
  setMaskBitmap = vi.fn()
  render = vi.fn()
  dispose = vi.fn()
  sampleCleanOutput = vi.fn(async () => ({ data: new Uint8ClampedArray([10, 20, 30, 255]), width: 1, height: 1 }))
}
let nextRenderer: () => Promise<FakeRenderer | null>
vi.mock("@/core/render/helpers/retouch.helpers", () => ({ applyRetouch: (source: unknown) => source }))
vi.mock("@/core/render/services/renderer.service", () => ({
  createRenderer: () => nextRenderer()
}))

let frames: Array<() => void> = []
const flushFrame = async () => {
  const run = frames
  frames = []
  run.forEach(f => f())
  await vi.advanceTimersByTimeAsync(0)
}
const bitmap = { width: 400, height: 200 } as ImageBitmap
const canvas = () => ({ width: 0, height: 0 }) as HTMLCanvasElement
const frame = (over: Partial<RenderFrame> = {}): RenderFrame => ({
  settings: createDefaultEditSettings(),
  masks: [],
  applyCrop: true,
  showOriginal: false,
  maskOverlayId: null,
  grainSeed: 7,
  ...over
})

function setup() {
  const deps = {
    loadLut: vi.fn(async () => null),
    loadMaskBitmap: vi.fn(async () => ({}) as ImageBitmap),
    invalidate: vi.fn(),
    onOutputSize: vi.fn(),
    onHistogram: vi.fn(),
    onBackend: vi.fn()
  } satisfies RenderControllerDeps
  return {
    deps,
    make: async () => new (await import("../../../services/render-controller.service")).RenderController(deps)
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  frames = []
  created.length = 0
  nextRenderer = async () => {
    const r = new FakeRenderer()
    created.push(r)
    return r
  }
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => frames.push(cb))
  vi.stubGlobal("cancelAnimationFrame", () => {
    frames = []
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("lifecycle", () => {
  it("reports the backend and asks for a frame once the renderer is ready; skips frames until then", async () => {
    let resolve!: (r: FakeRenderer) => void
    nextRenderer = () => new Promise(res => (resolve = res))
    const { deps, make } = setup()
    const c = await make()
    c.attach(canvas(), "auto")
    c.setSource(bitmap)
    c.requestRender(() => frame())
    await flushFrame()
    expect(deps.onOutputSize).toHaveBeenCalled() // still measured
    resolve(new FakeRenderer())
    await vi.advanceTimersByTimeAsync(0)
    expect(deps.onBackend).toHaveBeenCalledWith("webgl2", true)
    expect(deps.invalidate).toHaveBeenCalledTimes(1)
  })

  it("reports no backend when creation fails", async () => {
    nextRenderer = async () => null
    const { deps, make } = setup()
    const c = await make()
    c.attach(canvas(), "auto")
    await vi.advanceTimersByTimeAsync(0)
    expect(deps.onBackend).toHaveBeenCalledWith(null, false)
  })

  it("draws on the CPU when there is no GPU renderer at all", async () => {
    nextRenderer = async () => null
    const ctx = {
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 })),
      putImageData: vi.fn()
    }
    const { make } = setup()
    const c = await make()
    c.attach({ width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement, "auto")
    await vi.advanceTimersByTimeAsync(0)
    c.setSource(bitmap)
    c.requestRender(() => frame())
    await flushFrame()
    expect(ctx.drawImage).toHaveBeenCalled()
  })

  it("discards a renderer that resolves after a re-attach, and disposes the previous one on detach", async () => {
    const late: Array<(r: FakeRenderer) => void> = []
    nextRenderer = () => new Promise(res => late.push(res))
    const { deps, make } = setup()
    const c = await make()
    c.attach(canvas(), "auto")
    c.attach(canvas(), "webgl2")
    const stale = new FakeRenderer()
    late[0](stale)
    late[1](new FakeRenderer())
    await vi.advanceTimersByTimeAsync(0)
    expect(stale.dispose).toHaveBeenCalledOnce()
    expect(deps.onBackend).toHaveBeenCalledTimes(1)
  })

  it("a draft frame shrinks the canvas but still reports the full output size", async () => {
    const { deps, make } = setup()
    const c = await make()
    const cv = canvas()
    c.attach(cv, "auto")
    await vi.advanceTimersByTimeAsync(0)
    c.setSource({ width: 4000, height: 2000 } as ImageBitmap)
    c.requestRender(() => frame({ draft: true }))
    await flushFrame()
    expect([cv.width, cv.height]).toEqual([2000, 1000])
    expect(deps.onOutputSize).toHaveBeenLastCalledWith({ width: 4000, height: 2000 })
    c.requestRender(() => frame())
    await flushFrame()
    expect([cv.width, cv.height]).toEqual([4000, 2000])
  })

  it("detach disposes the renderer and cancels the pending frame", async () => {
    const { make } = setup()
    const c = await make()
    c.attach(canvas(), "auto")
    await vi.advanceTimersByTimeAsync(0)
    c.setSource(bitmap)
    c.requestRender(() => frame())
    c.detach()
    expect(created[0].dispose).toHaveBeenCalledOnce()
    await flushFrame()
    expect(created[0].render).not.toHaveBeenCalled()
  })
})

describe("frames", () => {
  async function ready() {
    const { deps, make } = setup()
    const c = await make()
    const cv = canvas()
    c.attach(cv, "auto")
    await vi.advanceTimersByTimeAsync(0)
    c.setSource(bitmap)
    return { c, deps, cv, r: created[0] }
  }

  it("coalesces a burst of requests into one render per animation frame (SRS-ENG-008)", async () => {
    const { c, r } = await ready()
    for (let i = 0; i < 100; i++) c.requestRender(() => frame())
    await flushFrame()
    expect(r.render).toHaveBeenCalledTimes(1)
  })

  it("renders nothing without a source bitmap", async () => {
    const { c, r } = await ready()
    c.setSource(null)
    c.requestRender(() => frame())
    await flushFrame()
    expect(r.render).not.toHaveBeenCalled()
  })

  it("resizes the canvas to the (cropped) output and passes the frame options through", async () => {
    const { c, deps, cv, r } = await ready()
    const settings = createDefaultEditSettings()
    c.requestRender(() =>
      frame({ settings, applyCrop: true, showOriginal: true, maskOverlayId: "m1", grainSeed: 42 })
    )
    await flushFrame()
    expect([cv.width, cv.height]).toEqual([400, 200])
    expect(deps.onOutputSize).toHaveBeenCalledWith({ width: 400, height: 200 })
    expect(r.render).toHaveBeenCalledWith(settings, [], {
      applyCrop: true,
      showOriginal: true,
      maskOverlayId: "m1",
      grainSeed: 42,
      detailScale: 1
    })
  })

  it("bakes retouch only when the spots change, and re-uploads after the source or renderer changes", async () => {
    const { c, r } = await ready()
    const s = createDefaultEditSettings()
    const spot = {
      id: "a",
      mode: "clone" as const,
      srcX: 0,
      srcY: 0,
      dstX: 0.5,
      dstY: 0.5,
      radius: 0.05,
      feather: 0,
      opacity: 100
    }
    const draw = async (settings = s) => {
      c.requestRender(() => frame({ settings }))
      await flushFrame()
    }
    await draw()
    await draw()
    expect(r.setImage).toHaveBeenCalledTimes(1)
    await draw({ ...s, retouch: [spot] })
    expect(r.setImage).toHaveBeenCalledTimes(2)
    await draw({ ...s, retouch: [spot] })
    expect(r.setImage).toHaveBeenCalledTimes(2)
    c.setSource(bitmap) // a new photo: the bake must be redone
    await draw({ ...s, retouch: [spot] })
    expect(r.setImage).toHaveBeenCalledTimes(3)
  })

  it("loads the LUT only when its key changes", async () => {
    const { c, deps } = await ready()
    const base = createDefaultEditSettings()
    const on = { ...base, lut: { ...base.lut, enabled: true, fileName: "a.cube" } }
    c.requestRender(() => frame({ settings: base }))
    await flushFrame()
    expect(deps.loadLut).not.toHaveBeenCalled() // "" -> "" is not a change
    c.requestRender(() => frame({ settings: on }))
    await flushFrame()
    c.requestRender(() => frame({ settings: on }))
    await flushFrame()
    expect(deps.loadLut).toHaveBeenCalledTimes(1)
    c.requestRender(() => frame({ settings: base }))
    await flushFrame()
    expect(deps.loadLut).toHaveBeenCalledTimes(2)
  })

  describe("while a LUT is still loading", () => {
    const withLut = (fileName: string, exposure = 0) => {
      const base = createDefaultEditSettings()
      return { ...base, exposure, lut: { ...base.lut, enabled: true, fileName } }
    }
    /** Every LUT load stays open until the test answers it: `answer(file)` resolves the loads of that file. */
    function gatedLuts(deps: { loadLut: ReturnType<typeof vi.fn> }) {
      const open: Array<{ file: string; resolve: (lut: unknown) => void }> = []
      deps.loadLut.mockImplementation(
        (s: ReturnType<typeof withLut>) =>
          new Promise(resolve => open.push({ file: s.lut.fileName ?? "", resolve }))
      )
      return async (file: string) => {
        for (const load of open) if (load.file === file) load.resolve({ file })
        await vi.advanceTimersByTimeAsync(0)
      }
    }

    it("an older LUT that arrives last neither replaces the newer one nor draws its old frame", async () => {
      const { c, deps, r } = await ready()
      const answer = gatedLuts(deps as never)
      c.requestRender(() => frame({ settings: withLut("old.cube") }))
      await flushFrame()
      c.requestRender(() => frame({ settings: withLut("new.cube") }))
      await flushFrame()
      await answer("new.cube")
      await answer("old.cube")
      expect(r.setLUT.mock.calls).toEqual([[{ file: "new.cube" }]])
      expect(r.render.mock.calls.map(([s]) => s.lut.fileName)).toEqual(["new.cube"])
    })

    it("frames of the same LUT wait for one load, and only the newest is drawn", async () => {
      const { c, deps, r } = await ready()
      const answer = gatedLuts(deps as never)
      for (const exposure of [1, 2, 3]) {
        c.requestRender(() => frame({ settings: withLut("a.cube", exposure) }))
        await flushFrame()
      }
      await answer("a.cube")
      expect(deps.loadLut).toHaveBeenCalledTimes(1)
      expect(r.setLUT).toHaveBeenCalledTimes(1)
      expect(r.render.mock.calls.map(([s]) => s.exposure)).toEqual([3])
    })

    it.each(["setSource", "detach"] as const)("draws nothing when %s ran meanwhile", async change => {
      const { c, deps, r } = await ready()
      const answer = gatedLuts(deps as never)
      c.requestRender(() => frame({ settings: withLut("a.cube") }))
      await flushFrame()
      if (change === "detach") c.detach()
      else c.setSource(null)
      await answer("a.cube")
      expect(r.setLUT).not.toHaveBeenCalled()
      expect(r.render).not.toHaveBeenCalled()
    })

    it("a LUT that cannot be read does not stop the frames", async () => {
      const { c, deps, r } = await ready()
      deps.loadLut.mockImplementation(() => Promise.reject(new Error("unreadable")))
      c.requestRender(() => frame({ settings: withLut("a.cube") }))
      await flushFrame()
      expect(r.setLUT).toHaveBeenCalledExactlyOnceWith(null)
      expect(r.render).toHaveBeenCalledTimes(1)
    })
  })

  it("requests each AI mask bitmap once, uploads it and asks for a new frame", async () => {
    const { c, deps, r } = await ready()
    const masks = [{ id: "ai1", kind: "ai-subject", bitmapRef: "ref1", enabled: true }] as never
    c.requestRender(() => frame({ masks }))
    await flushFrame()
    c.requestRender(() => frame({ masks }))
    await flushFrame()
    expect(deps.loadMaskBitmap).toHaveBeenCalledExactlyOnceWith("ref1")
    expect(r.setMaskBitmap).toHaveBeenCalledWith("ai1", expect.anything())
    expect(deps.invalidate).toHaveBeenCalled()
  })

  it("does not upload a mask bitmap into a renderer that was replaced meanwhile", async () => {
    const { c, deps, r } = await ready()
    let done!: (b: ImageBitmap) => void
    deps.loadMaskBitmap.mockImplementationOnce(() => new Promise(res => (done = res)))
    c.requestRender(() =>
      frame({ masks: [{ id: "ai1", kind: "ai-subject", bitmapRef: "r", enabled: true }] as never })
    )
    await flushFrame()
    c.detach()
    const mask = { close: vi.fn() }
    done(mask as never)
    await vi.advanceTimersByTimeAsync(0)
    expect(r.setMaskBitmap).not.toHaveBeenCalled()
    expect(mask.close).toHaveBeenCalledOnce()
  })

  it("publishes a histogram from the clean render target", async () => {
    const { c, deps } = await ready()
    vi.advanceTimersByTime(1000) // performance.now() must be past the first throttle interval
    c.requestRender(() => frame())
    await flushFrame()
    await vi.advanceTimersByTimeAsync(200)
    expect(deps.onHistogram).toHaveBeenCalled()
    expect(deps.onHistogram.mock.calls[0][0].maxCount).toBeGreaterThan(0)
  })

  it("drops a histogram whose photo was replaced while it was sampled", async () => {
    const { c, deps, r } = await ready()
    let done!: () => void
    const pixels = { data: new Uint8ClampedArray([10, 20, 30, 255]), width: 1, height: 1 }
    r.sampleCleanOutput.mockImplementation(() => new Promise(res => (done = () => res(pixels))))
    vi.advanceTimersByTime(1000)
    c.requestRender(() => frame())
    await flushFrame()
    await vi.advanceTimersByTimeAsync(200)
    expect(r.sampleCleanOutput).toHaveBeenCalled()
    c.setSource(null) // the viewer cleared the histogram for the next photo
    done()
    await vi.advanceTimersByTimeAsync(200)
    expect(deps.onHistogram).not.toHaveBeenCalled()
  })
})

describe("the photo on screen stays open while its cache drops it", () => {
  const closable = () => ({ width: 4, height: 2, close: vi.fn() })

  it("is closed when the next photo replaces it, and not before", async () => {
    const { closeBitmap } = await import("../../../services")
    const c = await setup().make()
    const [first, second] = [closable(), closable()]
    c.setSource(first as never)
    closeBitmap(first as never)
    c.setSource(first as never, { width: 4, height: 2 } as never) // the same bitmap again: still on screen
    expect(first.close).not.toHaveBeenCalled()
    c.setSource(second as never)
    expect(first.close).toHaveBeenCalledOnce()
    expect(second.close).not.toHaveBeenCalled() // still the cache's own
  })

  it("covers a bitmap handed over later, and dispose lets go of it", async () => {
    const { closeBitmap } = await import("../../../services")
    const c = await setup().make()
    const late = closable()
    c.setSource(null, { width: 4, height: 2 } as never)
    c.setBitmap(late as never)
    closeBitmap(late as never)
    expect(late.close).not.toHaveBeenCalled()
    c.dispose()
    expect(late.close).toHaveBeenCalledOnce()
  })
})

describe("linear-first open (a PV2 RAW before its 8-bit rendering exists)", () => {
  const linear = { kind: "linear", width: 300, height: 150, data: new Uint16Array(4), color: {} } as never

  it("renders from the linear image alone, sized from it, and keeps rendering when the bitmap arrives", async () => {
    const { deps, make } = setup()
    const c = await make()
    c.attach(canvas(), "auto")
    await vi.advanceTimersByTimeAsync(0)
    c.setSource(null, linear)
    c.requestRender(() => frame())
    await flushFrame()
    expect(created[0].setImage).toHaveBeenCalledTimes(1)
    expect(created[0].render).toHaveBeenCalledTimes(1)
    expect(deps.onOutputSize).toHaveBeenLastCalledWith({ width: 300, height: 150 })

    c.setBitmap(bitmap) // the CPU-only rendering: no re-upload, the GPU keeps its texture
    c.requestRender(() => frame())
    await flushFrame()
    expect(created[0].setImage).toHaveBeenCalledTimes(1)
    expect(created[0].render).toHaveBeenCalledTimes(2)
  })

  it("without a GPU it waits for the 8-bit rendering instead of drawing nothing wrong", async () => {
    nextRenderer = async () => null
    const { deps, make } = setup()
    const c = await make()
    const target = canvas()
    ;(target as unknown as { getContext: () => unknown }).getContext = () => ({ drawImage: vi.fn() })
    c.attach(target, "auto")
    await vi.advanceTimersByTimeAsync(0)
    c.setSource(null, linear)
    c.requestRender(() => frame())
    await flushFrame()
    expect(deps.onBackend).toHaveBeenCalledWith(null, false)
    expect(created).toHaveLength(0)
  })
})

describe("without a usable GPU", () => {
  const pixels = () => ({ data: new Uint8ClampedArray([100, 100, 100, 255]), width: 1, height: 1 }) as ImageData
  /** A canvas with a recording 2D context. */
  const canvas2d = () => {
    const ctx = { drawImage: vi.fn(), getImageData: vi.fn(pixels), putImageData: vi.fn() }
    return { ctx, canvas: { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement }
  }
  const unavailable = () => {
    nextRenderer = async () => Object.assign(new FakeRenderer(), { isAvailable: false })
  }
  const cropped = () => {
    const settings = createDefaultEditSettings()
    settings.exposure = 1
    settings.crop = { ...settings.crop, enabled: true, rect: { x: 0.25, y: 0.5, width: 0.5, height: 0.5 } }
    return settings
  }

  async function draw(over: Partial<RenderFrame>) {
    unavailable()
    const { deps, make } = setup()
    const c = await make()
    const { ctx, canvas } = canvas2d()
    c.attach(canvas, "auto")
    await vi.advanceTimersByTimeAsync(0)
    c.setSource(bitmap)
    c.requestRender(() => frame(over))
    await flushFrame()
    return { ctx, deps }
  }

  it("draws the cropped photo on the 2D canvas and applies the adjustments on the CPU", async () => {
    const { ctx } = await draw({ settings: cropped() })
    expect(ctx.drawImage).toHaveBeenCalledWith(bitmap, 100, 100, 200, 100, 0, 0, 200, 100)
    expect(ctx.putImageData.mock.calls[0][0].data[0]).toBeGreaterThan(100)
  })

  it("leaves the original untouched, and the whole frame uncropped, when asked", async () => {
    const { ctx } = await draw({ settings: cropped(), showOriginal: true, applyCrop: false })
    expect(ctx.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 400, 200, 0, 0, 400, 200)
    expect(ctx.putImageData).not.toHaveBeenCalled()
  })

  it("draws nothing while the renderer is still starting, and nothing after cancelPending", async () => {
    nextRenderer = () => new Promise(() => undefined)
    const { deps, make } = setup()
    const c = await make()
    const { ctx, canvas } = canvas2d()
    c.attach(canvas, "auto")
    c.setSource(bitmap)
    c.requestRender(() => frame())
    await flushFrame()
    expect(ctx.drawImage).not.toHaveBeenCalled()
    expect(deps.onHistogram).not.toHaveBeenCalled()
    const getFrame = vi.fn(() => frame())
    c.requestRender(getFrame)
    c.cancelPending()
    await flushFrame()
    expect(getFrame).not.toHaveBeenCalled()
  })

  it("waits for the 8-bit rendering when only the linear source is there", async () => {
    unavailable()
    const { make } = setup()
    const c = await make()
    const { ctx, canvas } = canvas2d()
    c.attach(canvas, "auto")
    await vi.advanceTimersByTimeAsync(0)
    c.setSource(null, { kind: "linear", width: 40, height: 20 } as never)
    c.requestRender(() => frame())
    await flushFrame()
    expect([canvas.width, canvas.height]).toEqual([40, 20])
    expect(ctx.drawImage).not.toHaveBeenCalled()
  })

  it("does nothing on a canvas without a 2D context", async () => {
    unavailable()
    const { make } = setup()
    const c = await make()
    const getContext = vi.fn(() => null)
    c.attach({ width: 0, height: 0, getContext } as unknown as HTMLCanvasElement, "auto")
    await vi.advanceTimersByTimeAsync(0)
    c.setSource(bitmap)
    c.requestRender(() => frame())
    await flushFrame()
    expect(getContext).toHaveBeenCalled()
  })
})
