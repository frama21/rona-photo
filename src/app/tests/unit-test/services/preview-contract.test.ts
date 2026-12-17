/** The single preview render contract (ADR-0030): a preview starts from Develop's own source and can be dropped. */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { waitUntil } from "@/test/wait"

const renderRecordToCanvas = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/core/render/services/record-render.service", () => ({
  renderRecordToCanvas: (...a: unknown[]) => renderRecordToCanvas(...a)
}))
const loadEditSource = vi.fn()
await mockModule("@/shared/services/processing/services/preview-loader.service", () => ({
  loadEditSource: (...a: unknown[]) => loadEditSource(...a)
}))
const disposeRenderer = vi.fn()
const snapshot = vi.fn(async () => ({ width: 2, height: 2, close: vi.fn() }))
await mockModule("@/core/render/services/renderer-lease.service", () => ({
  createRendererLease: () => ({
    canvas: {},
    acquire: async () => ({ isAvailable: true, snapshot }),
    dispose: () => disposeRenderer()
  })
}))
const readAsset = vi.fn(async () => new Blob(["x"]))
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { readAsset: (...a: unknown[]) => readAsset(...(a as [])) }
}))
await mockModule("@/app/stores", () => ({
  useAppStore: { getState: () => ({ catalog: { projectId: "p" }, ui: { gpuBackend: "auto" } }) }
}))

const settings = { profile: "x" } as never
const image = (over: Record<string, unknown> = {}) =>
  ({ id: "a", isRaw: false, editSettings: {}, masks: [], ...over }) as never

beforeEach(() => {
  resetModules()
  vi.clearAllMocks()
  stubGlobal("createImageBitmap", async () => ({ width: 4, height: 4, close: vi.fn() }))
  stubGlobal(
    "OffscreenCanvas",
    class {
      getContext() {
        return { drawImage: vi.fn() }
      }
      convertToBlob = async () => new Blob(["jpeg"])
    }
  )
  stubGlobal(
    "FileReader",
    class {
      onload: (() => void) | null = null
      result = "data:image/jpeg;base64,AAAA"
      readAsDataURL() {
        queueMicrotask(() => this.onload?.())
      }
    }
  )
})

const load = () => import("@/shared/services/processing/services/preview-render.service")

describe("renderSettingsPreview", () => {
  it("renders a PV2 RAW from the linear image Develop uses, so the profile and tone maths apply", async () => {
    const linear = { kind: "linear", width: 8, height: 4 }
    const bitmap = { width: 8, height: 4, close: vi.fn() }
    loadEditSource.mockResolvedValue({ bitmap, linear })
    const { renderSettingsPreview } = await load()
    const url = await renderSettingsPreview(image({ isRaw: true }), settings, [], 160)
    expect(url).toMatch(/^data:image\/jpeg/)
    const [, , source, record, opts] = renderRecordToCanvas.mock.calls[0] as [
      unknown,
      unknown,
      unknown,
      { editSettings: unknown },
      { linear: unknown; maxDim: number }
    ]
    expect(source).toBe(bitmap)
    expect(opts.linear).toBe(linear)
    expect(opts.maxDim).toBe(160)
    expect(record.editSettings).toEqual(settings) // the settings asked for, not the record's committed ones
    expect(readAsset).not.toHaveBeenCalled() // the 8-bit demosaic (default profile baked in) is not used
  })

  it("always renders the photo's own camera look, also for a snapshot saved before its match (ADR-0032)", async () => {
    loadEditSource.mockResolvedValue({
      bitmap: { width: 8, height: 4, close: vi.fn() },
      linear: { kind: "linear" }
    })
    const { createDefaultEditSettings } = await import("@/core/entities/edit-settings")
    const match = { curve: { contrast: 1.2, pivot: 0.6, white: 1.2 }, saturation: 1.05, sectors: [] }
    const own = createDefaultEditSettings()
    own.cameraProfile.match = match
    const snapshot = createDefaultEditSettings() // saved before the match existed
    snapshot.exposure = 0.5
    const { renderSettingsPreview } = await load()
    await renderSettingsPreview(image({ isRaw: true, editSettings: own }), snapshot, [], 160)
    const record = (renderRecordToCanvas.mock.calls[0] as unknown[])[3] as {
      editSettings: { exposure: number; cameraProfile: { match: unknown } }
    }
    expect(record.editSettings.exposure).toBe(0.5)
    expect(record.editSettings.cameraProfile.match).toEqual(match)
    expect(snapshot.cameraProfile.match).toBeUndefined() // the caller's settings are left alone
  })

  it("keeps the 8-bit source for a photo that has no linear image", async () => {
    const { renderSettingsPreview } = await load()
    await renderSettingsPreview(image({ isRaw: false }), settings, [], 160)
    expect(loadEditSource).not.toHaveBeenCalled()
    expect(readAsset).toHaveBeenCalled()
    expect((renderRecordToCanvas.mock.calls[0] as unknown[])[4]).toMatchObject({ linear: undefined })
  })

  it("falls back to the 8-bit preview for a RAW whose linear source cannot be built", async () => {
    loadEditSource.mockResolvedValue(null)
    const { renderSettingsPreview } = await load()
    expect(await renderSettingsPreview(image({ isRaw: true }), settings, [], 160)).toMatch(/^data:/)
    expect(readAsset).toHaveBeenCalled()
  })

  it("an enhanced .DNG is not rendered from a linear source (it has none)", async () => {
    const { renderSettingsPreview } = await load()
    await renderSettingsPreview(image({ isRaw: true, enhanced: {} }), settings, [], 160)
    expect(loadEditSource).not.toHaveBeenCalled()
  })

  it("drops a preview whose signal was aborted before its turn: nothing is rendered (hover never piles up)", async () => {
    let release!: () => void
    loadEditSource.mockImplementation(
      () => new Promise(res => (release = () => res({ bitmap: { width: 1, height: 1 }, linear: {} })))
    )
    const { renderSettingsPreview } = await load()
    const first = renderSettingsPreview(image({ id: "1", isRaw: true }), settings, [], 160)
    const controller = new AbortController()
    const second = renderSettingsPreview(image({ id: "2", isRaw: true }), settings, [], 160, controller.signal)
    controller.abort() // the pointer moved on while the first render was still running
    await waitUntil(() => expect(loadEditSource).toHaveBeenCalledTimes(1))
    release()
    expect(await first).toMatch(/^data:/)
    expect(await second).toBeNull()
    expect(renderRecordToCanvas).toHaveBeenCalledTimes(1)
    expect(loadEditSource).toHaveBeenCalledTimes(1) // not even loaded for the dropped one
  })

  it("keeps its source open until the render ended, though the cache dropped it meanwhile", async () => {
    const bitmap = { width: 8, height: 4, close: vi.fn() }
    loadEditSource.mockResolvedValue({ bitmap, linear: {} })
    let finish!: () => void
    renderRecordToCanvas.mockImplementationOnce(() => new Promise(res => (finish = () => res(undefined))))
    const { renderSettingsPreview } = await load()
    const { closeBitmap } = await import("@/core/render/services")
    const url = renderSettingsPreview(image({ isRaw: true }), settings, [], 160)
    await waitUntil(() => expect(renderRecordToCanvas).toHaveBeenCalled())
    closeBitmap(bitmap as never)
    expect(bitmap.close).not.toHaveBeenCalled()
    finish()
    expect(await url).toMatch(/^data:/)
    expect(bitmap.close).toHaveBeenCalledTimes(1)
  })

  it("a project switch frees the renderer only after the preview being rendered", async () => {
    loadEditSource.mockResolvedValue({ bitmap: { width: 8, height: 4, close: vi.fn() }, linear: {} })
    let finish!: () => void
    renderRecordToCanvas.mockImplementationOnce(() => new Promise(res => (finish = () => res(undefined))))
    const { renderSettingsPreview, disposePreviewRenderer } = await load()
    const url = renderSettingsPreview(image({ isRaw: true }), settings, [], 160)
    await waitUntil(() => expect(renderRecordToCanvas).toHaveBeenCalled())
    disposePreviewRenderer()
    expect(disposeRenderer).not.toHaveBeenCalled()
    finish()
    await url
    await waitUntil(() => expect(disposeRenderer).toHaveBeenCalledTimes(1))
  })
})
