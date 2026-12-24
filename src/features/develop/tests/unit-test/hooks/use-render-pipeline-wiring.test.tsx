/** The hook wires the viewer canvas to the render controller and carries the opened source into it. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { advanceTimers } from "@/test/wait"
import { makeImageRecord } from "@/test/factories"
import { act, renderHook } from "@testing-library/react"
import type { ImageRecord } from "@/core/entities/image-record"
import type { PhotoLook } from "@/core/entities/edit-settings"
import type { LinearImage } from "@/core/color/types"
import type { OpenedSource } from "@/core/render"
import type { RenderControllerDeps } from "@/core/render/types"

const openEditSource = vi.fn<(image: ImageRecord, signal?: AbortSignal) => Promise<OpenedSource | null>>()
const matchFor =
  vi.fn<(image: ImageRecord, linear: LinearImage, preview?: ImageBitmap | null) => Promise<unknown>>()

const controllers: FakeController[] = []
class FakeController {
  attach = vi.fn<(canvas: HTMLCanvasElement, preference: string) => void>()
  detach = vi.fn()
  dispose = vi.fn()
  setSource = vi.fn()
  setBitmap = vi.fn()
  requestRender = vi.fn<(getFrame: () => unknown) => void>()
  cancelPending = vi.fn()
  constructor(readonly deps: RenderControllerDeps) {
    controllers.push(this)
  }
}

await mockModule("@/shared/services/catalog", async original => ({ ...original, openEditSource }))
await mockModule("@/core/render", async original => ({ ...original, RenderController: FakeController }))
await mockModule("@/features/develop/helpers", async original => ({ ...original, matchFor }))

import { useRenderPipeline } from "../../../hooks"
import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { useAppStore } from "@/app/stores"
import { REFINE_INDICATOR_DELAY_MS } from "../../../constants"

const photo = makeImageRecord("a", { isRaw: true })
const linear = { width: 2, height: 2 } as LinearImage
const bitmap = () => ({ width: 4, height: 2, close: vi.fn() }) as unknown as ImageBitmap
const look = { exposure: 1 } as unknown as PhotoLook
const controller = () => controllers[controllers.length - 1]!
const flush = () => act(async () => undefined)

let applyPhotoMatch: ReturnType<typeof vi.fn>
beforeEach(() => {
  controllers.length = 0
  openEditSource.mockReset().mockResolvedValue(null)
  matchFor.mockReset().mockResolvedValue(undefined)
  applyPhotoMatch = vi.fn()
  useEditorStore.setState({ applyPhotoMatch } as never)
})

describe("useRenderPipeline — the canvas and the controller", () => {
  it("attaches the controller to the canvas with the GPU preference and releases it on unmount", async () => {
    const hook = renderHook(() => useRenderPipeline(null))
    const canvas = document.createElement("canvas")
    await act(async () => hook.result.current.canvasRef(canvas))
    expect(controller().attach).toHaveBeenCalledWith(canvas, useAppStore.getState().ui.gpuBackend)
    hook.unmount()
    expect(controller().detach).toHaveBeenCalled()
    expect(controller().dispose).toHaveBeenCalled()
  })

  it("takes the output size from the controller only for the photo that is open, and ignores an unchanged size", async () => {
    openEditSource.mockResolvedValue({ linear: null, bitmap: bitmap(), complete: Promise.resolve(null) })
    const hook = renderHook(() => useRenderPipeline(photo))
    await flush()
    expect(hook.result.current.outputSize.width).toBe(0)
    await act(async () => controller().deps.onOutputSize({ width: 300, height: 200 }))
    const first = hook.result.current.outputSize
    expect(first).toMatchObject({ width: 300, height: 200 })
    await act(async () => controller().deps.onOutputSize({ width: 300, height: 200 }))
    expect(hook.result.current.outputSize).toBe(first)
  })

  it("reports the backend and GPU availability the controller resolved", async () => {
    const hook = renderHook(() => useRenderPipeline(null))
    expect(hook.result.current.gpuAvailable).toBe(true)
    await act(async () => controller().deps.onBackend("webgl2", false))
    expect(hook.result.current.gpuAvailable).toBe(false)
    expect(hook.result.current.activeBackend).toBe("webgl2")
  })

  it("asks for a frame on mount and again when what a frame shows changes, and cancels it on unmount", async () => {
    const hook = renderHook(() => useRenderPipeline(photo))
    await act(async () => hook.result.current.canvasRef(document.createElement("canvas")))
    await flush()
    const c = controller()
    const base = c.requestRender.mock.calls.length
    expect(base).toBeGreaterThan(0)
    expect(c.requestRender.mock.calls[0]![0]()).toMatchObject({ settings: photo.editSettings })

    await act(async () => useEditorStore.setState({ beforeAfter: true }))
    expect(c.requestRender.mock.calls).toHaveLength(base + 1)
    await act(async () => useEditorStore.setState({ editSettings: { ...photo.editSettings } }))
    expect(c.requestRender.mock.calls).toHaveLength(base + 1) // not an input of a frame

    const ui = useAppStore.getState().ui
    await act(async () => useAppStore.setState({ ui: { ...ui, openPanels: ["masking"] } } as never))
    expect(c.requestRender.mock.calls).toHaveLength(base + 2)
    await act(async () => useDevelopUiStore.setState({ mobileBottomSheet: "masks" }))
    expect(c.requestRender.mock.calls).toHaveLength(base + 3)

    hook.unmount()
    expect(c.cancelPending).toHaveBeenCalled()
    await act(async () => useAppStore.setState({ ui }))
    useDevelopUiStore.setState({ mobileBottomSheet: "none" })
    useEditorStore.setState({ beforeAfter: false })
  })
})

describe("useRenderPipeline — a RAW opened from its linear image", () => {
  it("fits the colour match once and applies it", async () => {
    matchFor.mockResolvedValue(look)
    openEditSource.mockResolvedValue({ linear, bitmap: bitmap(), complete: Promise.resolve(null) })
    renderHook(() => useRenderPipeline(photo))
    await flush()
    expect(matchFor).toHaveBeenCalledWith(photo, linear)
    expect(applyPhotoMatch).toHaveBeenCalledWith("a", look)
  })

  it("leaves the photo alone when the match was skipped", async () => {
    openEditSource.mockResolvedValue({ linear, bitmap: bitmap(), complete: Promise.resolve(null) })
    renderHook(() => useRenderPipeline(photo))
    await flush()
    expect(matchFor).toHaveBeenCalled()
    expect(applyPhotoMatch).not.toHaveBeenCalled()
  })

  it("shows the refining indicator when the 8-bit rendering is late, then hands it to the controller", async () => {
    vi.useFakeTimers()
    try {
      let complete!: (source: { bitmap: ImageBitmap } | null) => void
      openEditSource.mockResolvedValue({
        linear,
        bitmap: null,
        complete: new Promise<{ bitmap: ImageBitmap } | null>(resolve => {
          complete = resolve
        }) as OpenedSource["complete"]
      })
      const hook = renderHook(() => useRenderPipeline(photo))
      await act(async () => advanceTimers(1))
      expect(hook.result.current.refining).toBe(false)
      await act(async () => advanceTimers(REFINE_INDICATOR_DELAY_MS))
      expect(hook.result.current.refining).toBe(true)
      expect(hook.result.current.loading).toBe(false)

      const final = bitmap()
      await act(async () => complete({ bitmap: final }))
      expect(controller().setBitmap).toHaveBeenCalledWith(final)
      expect(hook.result.current.refining).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it("keeps the spinner without a GPU until the bitmap is there", async () => {
    openEditSource.mockResolvedValue({ linear, bitmap: null, complete: new Promise<never>(() => undefined) })
    const hook = renderHook(() => useRenderPipeline(photo))
    await act(async () => controller().deps.onBackend(null, false))
    // gpuAvailable is now false, so reopening the photo (retry) keeps loading
    await act(async () => hook.result.current.retry())
    await flush()
    expect(hook.result.current.loading).toBe(true)
  })
})

describe("useRenderPipeline — a cold RAW's decode", () => {
  const open = async (interim: Promise<LinearImage | null>, complete: Promise<unknown>) => {
    const preview = bitmap()
    openEditSource.mockResolvedValue({
      linear: null,
      bitmap: preview,
      preview: true,
      interim,
      complete: complete as never
    })
    const hook = renderHook(() => useRenderPipeline(photo))
    await flush()
    return { hook, preview }
  }

  it("becomes editable on the half-size source after fitting the match once", async () => {
    matchFor.mockResolvedValue(look)
    const { preview } = await open(Promise.resolve(linear), new Promise(() => undefined))
    await flush()
    expect(matchFor).toHaveBeenCalledWith(photo, linear, preview)
    expect(applyPhotoMatch).toHaveBeenCalledWith("a", look)
    expect(controller().setSource).toHaveBeenLastCalledWith(preview, linear)
    expect(useDevelopUiStore.getState().rawPreview).toBe("interim")
  })

  it("stays view-only when the half-size source could not be built", async () => {
    await open(Promise.resolve(null), new Promise(() => undefined))
    await flush()
    expect(matchFor).not.toHaveBeenCalled()
    expect(useDevelopUiStore.getState().rawPreview).toBe("jpeg")
  })

  it("does not take the half-size source once the final decode has arrived", async () => {
    let interim!: (l: LinearImage) => void
    const finalBitmap = bitmap()
    const { preview } = await open(
      new Promise<LinearImage | null>(resolve => {
        interim = resolve
      }),
      Promise.resolve({ bitmap: finalBitmap, linear: null })
    )
    await flush()
    expect(controller().setSource).toHaveBeenLastCalledWith(finalBitmap, null)
    await act(async () => interim(linear))
    expect(controller().setSource).not.toHaveBeenCalledWith(preview, linear)
    expect(useDevelopUiStore.getState().rawPreview).toBe("none")
  })

  it("fails the open when the final decode produced nothing", async () => {
    const { hook } = await open(Promise.resolve(null), Promise.resolve(null))
    await flush()
    expect(hook.result.current.failed).toBe(true)
  })

  it("fits the match on the final source when the half-size one did not", async () => {
    matchFor.mockResolvedValue(look)
    const final = { bitmap: bitmap(), linear }
    const { preview } = await open(Promise.resolve(null), Promise.resolve(final))
    await flush()
    expect(matchFor).toHaveBeenCalledWith(photo, linear, preview)
    expect(applyPhotoMatch).toHaveBeenCalledWith("a", look)
    expect(controller().setSource).toHaveBeenLastCalledWith(final.bitmap, linear)
  })

  it("waits for the fit already running on the half-size source instead of fitting the final one too", async () => {
    let fit!: (l: unknown) => void
    matchFor.mockReturnValue(
      new Promise(resolve => {
        fit = resolve
      })
    )
    const final = { bitmap: bitmap(), linear: { ...linear } }
    const { preview } = await open(Promise.resolve(linear), Promise.resolve(final))
    await flush()
    expect(controller().setSource).toHaveBeenLastCalledWith(preview, null) // no colour jump: still the preview
    await act(async () => fit(look))
    expect(matchFor).toHaveBeenCalledTimes(1)
    expect(applyPhotoMatch).toHaveBeenCalledTimes(1)
    expect(controller().setSource).toHaveBeenLastCalledWith(final.bitmap, final.linear)
    expect(useDevelopUiStore.getState().rawPreview).toBe("none")
  })

  it("drops a match that finished after another photo was opened", async () => {
    let fit!: (l: unknown) => void
    matchFor.mockReturnValue(
      new Promise(resolve => {
        fit = resolve
      })
    )
    const { hook } = await open(Promise.resolve(null), Promise.resolve({ bitmap: bitmap(), linear }))
    await flush()
    hook.unmount()
    await act(async () => fit(look))
    expect(applyPhotoMatch).not.toHaveBeenCalled()
  })
})
