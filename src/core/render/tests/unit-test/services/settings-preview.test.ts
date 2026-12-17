/** A settings preview needs a project and a renderer; without them it renders nothing. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { waitUntil } from "@/test/wait"

const readAsset = vi.fn(async (..._a: unknown[]) => new Blob(["jpg"]))
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { readAsset: (...a: unknown[]) => readAsset(...a) }
}))

const renderer = { isAvailable: true, snapshot: vi.fn(), dispose: vi.fn() }
const lease = { acquire: vi.fn(async () => renderer as unknown), canvas: {}, dispose: vi.fn() }
await mockModule("@/core/render/services/renderer-lease.service", () => ({ createRendererLease: () => lease }))
const renderRecord = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/core/render/services/record-render.service", () => ({
  renderRecordToCanvas: (...a: unknown[]) => renderRecord(...a)
}))

import { FakeCanvas, stubCanvas } from "../../../../../test/render-fake-canvas"
import { SettingsPreviewRenderer } from "../../../services/settings-preview.service"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"

describe("SettingsPreviewRenderer", () => {
  it("renders nothing without a project, or when aborted before its turn", async () => {
    const loadSource = vi.fn()
    const preview = new SettingsPreviewRenderer({ gpuPreference: () => "auto", projectId: () => null, loadSource })
    const image = { id: "a", isRaw: false, editSettings: createDefaultEditSettings() } as never
    const settings = createDefaultEditSettings()
    expect(await preview.render(image, settings, [])).toBeNull()
    const aborted = new AbortController()
    aborted.abort()
    expect(await preview.render(image, settings, [], 160, aborted.signal)).toBeNull()
    expect(readAsset).not.toHaveBeenCalled()
    expect(loadSource).not.toHaveBeenCalled()
  })
})

describe("SettingsPreviewRenderer rendering", () => {
  const settings = createDefaultEditSettings()
  const photo = (id: string, over: object = {}) =>
    ({ id, isRaw: false, editSettings: createDefaultEditSettings(), ...over }) as never
  let bitmaps: FakeCanvas[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    stubCanvas()
    stubGlobal(
      "OffscreenCanvas",
      class extends FakeCanvas {
        convertToBlob = async () => new Blob(["out"], { type: "image/jpeg" })
      }
    )
    bitmaps = []
    stubGlobal(
      "createImageBitmap",
      async (_from: unknown, opts?: { resizeWidth: number; resizeHeight: number }) => {
        const b = new FakeCanvas(opts?.resizeWidth ?? 1000, opts?.resizeHeight ?? 500)
        bitmaps.push(b)
        return b
      }
    )
    renderer.isAvailable = true
    renderer.snapshot.mockResolvedValue(new FakeCanvas(2, 1))
  })
  afterEach(() => unstubAllGlobals())

  const make = (loadSource = vi.fn()) =>
    new SettingsPreviewRenderer({ gpuPreference: () => "auto", projectId: () => "p", loadSource })

  it("renders the settings as a JPEG data URL from a downscaled source it keeps", async () => {
    const preview = make()
    const out = await preview.render(photo("a"), settings, [], 160)
    expect(out).toBe("data:image/jpeg;base64,b3V0")
    const [, , source, record, opts] = renderRecord.mock.calls[0]
    expect([(source as FakeCanvas).width, (source as FakeCanvas).height]).toEqual([320, 160])
    expect(record).toMatchObject({ id: "a", masks: [] })
    expect(opts).toMatchObject({ maxDim: 160, projectId: "p", applyCrop: true })
    await preview.render(photo("a"), settings, [], 160)
    expect(readAsset).toHaveBeenCalledTimes(1)
  })

  it("closes the oldest source past eight, and the rest on dispose", async () => {
    const preview = make()
    for (let i = 0; i < 9; i++) await preview.render(photo(`p${i}`), settings, [], 640)
    expect(bitmaps.map(b => b.closed)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0])
    preview.dispose()
    await waitUntil(() => expect(lease.dispose).toHaveBeenCalledTimes(1))
    expect(bitmaps.map(b => b.closed)).toEqual(Array(9).fill(1))
  })

  it.each([
    ["no renderer", () => lease.acquire.mockResolvedValueOnce(null)],
    ["a renderer that is not available", () => (renderer.isAvailable = false)]
  ])("draws on the CPU with %s, as Develop does", async (_why, arrange) => {
    arrange()
    expect(await make().render(photo("a"), settings, [], 640)).toBe("data:image/jpeg;base64,b3V0")
    expect(renderRecord.mock.calls[0][0]).toMatchObject({ isAvailable: false })
    expect(renderer.snapshot).not.toHaveBeenCalled()
  })

  it("renders a RAW from Develop's linear source", async () => {
    const linear = { kind: "linear" }
    const loadSource = vi.fn(async () => ({ bitmap: new FakeCanvas(4, 2), linear }))
    await make(loadSource as never).render(photo("r", { isRaw: true }), settings, [])
    expect(renderRecord.mock.calls[0][4]).toMatchObject({ linear })
    expect(readAsset).not.toHaveBeenCalled()
  })

  it("falls back to the stored preview when a RAW's source cannot be loaded", async () => {
    const loadSource = vi.fn(async () => Promise.reject(new Error("decode")))
    expect(await make(loadSource as never).render(photo("r", { isRaw: true }), settings, [])).not.toBeNull()
    expect(renderRecord.mock.calls[0][4]).toMatchObject({ linear: undefined })
  })

  it.each([
    ["no stored preview", () => readAsset.mockResolvedValueOnce(null as never)],
    ["an undecodable preview", () => stubGlobal("createImageBitmap", async () => Promise.reject(new Error("x")))],
    ["no snapshot", () => renderer.snapshot.mockResolvedValue(null)]
  ])("is null with %s", async (_why, arrange) => {
    arrange()
    expect(await make().render(photo("a"), settings, [], 640)).toBeNull()
  })

  it("stops after the source when aborted meanwhile", async () => {
    const abort = new AbortController()
    readAsset.mockImplementationOnce(async () => {
      abort.abort()
      return new Blob(["jpg"])
    })
    expect(await make().render(photo("a"), settings, [], 640, abort.signal)).toBeNull()
    expect(lease.acquire).not.toHaveBeenCalled()
  })
})
