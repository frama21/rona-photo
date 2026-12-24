/** One thumbnail regeneration: what it renders from, what it writes, and when it declines. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"

const storage = {
  readAsset: vi.fn(async (..._a: unknown[]) => null as Blob | null),
  writeAsset: vi.fn(async (..._a: unknown[]) => undefined),
  deleteThumbGeneration: vi.fn(async (..._a: unknown[]) => undefined)
}
await mockModule("@/core/storage/services/storage.service", () => ({ storage }))
const renderer = {
  isAvailable: true,
  snapshot: vi.fn(),
  hasMaskBitmap: vi.fn((id: string) => id === "loaded"),
  setMaskBitmap: vi.fn()
}
const lease = {
  canvas: { name: "lease" },
  acquire: vi.fn(async () => renderer as unknown),
  peek: vi.fn(() => renderer as unknown),
  dispose: vi.fn()
}
const leaseOptions: { preference: () => string }[] = []
await mockModule("@/core/render/services/renderer-lease.service", () => ({
  createRendererLease: (o: { preference: () => string }) => (leaseOptions.push(o), lease)
}))
const render = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/core/render/services/record-render.service", () => ({
  renderRecordToCanvas: (...a: unknown[]) => render(...a)
}))
const thumbs = vi.fn(async (..._a: unknown[]) => [{ name: "sm", blob: new Blob(["t"]) }])
await mockModule("@/core/codecs/decode/helpers/thumbnail-generator.helpers", () => ({
  generateThumbnails: (...a: unknown[]) => thumbs(...a)
}))

import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { renderSignature } from "../../../../entities/image-record/services/render-signature.service"
import type { ImageRecord } from "../../../../entities/image-record/types/image-record.types"
import { markRawDecodeFailed } from "../../../../codecs/decode/services/raw-failures.service"
import { ThumbnailRenderer } from "../../../services/thumbnail-render.service"
import { NEEDS_LINEAR } from "../../../constants/thumbnail.constants"
import { FakeCanvas } from "../../../../../test/render-fake-canvas"

const photo = (over: Partial<ImageRecord> = {}) =>
  ({
    id: "a",
    isRaw: false,
    processed: true,
    editSettings: createDefaultEditSettings(),
    masks: [],
    ...over
  }) as ImageRecord
/** A PV2 RAW whose look is already fitted (`photoMatchVersion`), unless told otherwise. */
const raw = (over: Partial<ImageRecord> = {}) =>
  photo({ isRaw: true, processVersion: 2, photoMatchVersion: 999, ...over } as Partial<ImageRecord>)

function setup(record: ImageRecord) {
  let open: string | null = "p"
  const deps = {
    projectId: () => open,
    record: () => record,
    generation: vi.fn((): string | undefined => undefined),
    setGeneration: vi.fn(),
    gpuPreference: () => "auto" as const,
    busy: () => false,
    constrained: () => false,
    loadLinear: vi.fn(async (): Promise<object | null> => null),
    storeLook: vi.fn(async () => false),
    warm: vi.fn(async () => true)
  }
  const thumbnail = new ThumbnailRenderer(deps as never)
  return { deps, thumbnail, close: () => (open = "other"), go: () => thumbnail.regenerate(record, "p") }
}

let source: { close: ReturnType<typeof vi.fn> }
let snapshot: { close: ReturnType<typeof vi.fn> }

beforeEach(() => {
  vi.clearAllMocks()
  storage.readAsset.mockResolvedValue(new Blob(["preview"]))
  source = { close: vi.fn() }
  snapshot = { close: vi.fn() }
  renderer.isAvailable = true
  renderer.snapshot.mockResolvedValue(snapshot)
  lease.acquire.mockResolvedValue(renderer)
  stubGlobal("createImageBitmap", async (from: unknown) => (from instanceof Blob ? source : snapshot))
  stubGlobal("OffscreenCanvas", FakeCanvas)
})
afterEach(() => unstubAllGlobals())

describe("ThumbnailRenderer.regenerate", () => {
  it("renders the preview, writes the new generation and frees both bitmaps", async () => {
    const record = photo()
    const { go, deps } = setup(record)
    expect(await go()).toBe(true)
    expect(storage.writeAsset).toHaveBeenCalledWith(
      "p",
      "thumbnails",
      `a.${renderSignature(record)}.jpg`,
      expect.any(Blob),
      "sm"
    )
    expect(deps.setGeneration).toHaveBeenCalledWith("a", renderSignature(record))
    expect(storage.deleteThumbGeneration).not.toHaveBeenCalled()
    expect([source.close.mock.calls.length, snapshot.close.mock.calls.length]).toEqual([1, 1])
  })

  it("removes the AI mask textures the job uploaded", async () => {
    const masks = [
      { id: "loaded", kind: "ai-subject" },
      { id: "absent", kind: "ai-subject" },
      { id: "loaded", kind: "linear" }
    ]
    await setup(photo({ masks } as never)).go()
    expect(renderer.setMaskBitmap.mock.calls).toEqual([["loaded", null]])
  })

  it("does nothing without the photo's project open", async () => {
    const { thumbnail, close } = setup(photo())
    expect(await thumbnail.regenerate(photo(), null)).toBe(false)
    close()
    expect(await thumbnail.regenerate(photo(), "p")).toBe(false)
    expect(storage.readAsset).not.toHaveBeenCalled()
  })

  it.each([
    ["the preview is missing", () => storage.readAsset.mockResolvedValueOnce(null)],
    [
      "the preview does not decode",
      () => stubGlobal("createImageBitmap", async () => Promise.reject(new Error("x")))
    ],
    ["there is no renderer", () => lease.acquire.mockResolvedValue(null)],
    ["the snapshot fails", () => renderer.snapshot.mockResolvedValue(null)]
  ])("writes nothing when %s", async (_why, arrange) => {
    arrange()
    expect(await setup(photo()).go()).toBe(false)
    expect(storage.writeAsset).not.toHaveBeenCalled()
  })

  it("writes nothing when another project opens while the thumbnails are generated", async () => {
    const { go, close, deps } = setup(photo())
    thumbs.mockImplementationOnce(async () => (close(), []))
    expect(await go()).toBe(false)
    expect(deps.setGeneration).not.toHaveBeenCalled()
  })

  it("renders on its own 2D canvas when the renderer is unavailable", async () => {
    renderer.isAvailable = false
    const { go } = setup(photo())
    expect(await go()).toBe(true)
    expect(await go()).toBe(true)
    const [first, second] = render.mock.calls.map(c => c[1])
    expect(first).toBeInstanceOf(FakeCanvas)
    expect(second).toBe(first)
    expect(render.mock.calls[0][4]).toMatchObject({ linear: null })
    expect(renderer.snapshot).not.toHaveBeenCalled()
  })

  it("renders a PV2 RAW from its linear source, and waits for one that is gone", async () => {
    const { go, deps } = setup(raw())
    expect(await go()).toBe(NEEDS_LINEAR)
    expect(render).not.toHaveBeenCalled()
    const linear = { kind: "linear" }
    deps.loadLinear.mockResolvedValue(linear)
    expect(await go()).toBe(true)
    expect(render.mock.calls[0][4]).toMatchObject({ linear })
  })

  it("renders a RAW that cannot be decoded from its preview, unfitted, instead of asking for a decode", async () => {
    markRawDecodeFailed("broken")
    const { go, deps } = setup(raw({ id: "broken", photoMatchVersion: 0 } as never))
    expect(await go()).toBe(true)
    expect(render.mock.calls[0][4]).toMatchObject({ linear: null })
    expect(deps.storeLook).not.toHaveBeenCalled()
  })

  it("fits the camera look first, and needs the linear source while it is unfitted", async () => {
    const { go, deps } = setup(raw({ photoMatchVersion: 0 } as never))
    expect(await go()).toBe(NEEDS_LINEAR)
    expect(deps.storeLook).not.toHaveBeenCalled()
    const linear = { kind: "linear" }
    deps.loadLinear.mockResolvedValue(linear)
    expect(await go()).toBe(NEEDS_LINEAR) // storeLook did not change the record
    expect(deps.storeLook).toHaveBeenCalledWith(expect.anything(), linear, "p")
  })

  it("has nothing to render for an unedited photo, or a generation already on disk", async () => {
    expect(await setup(photo({ processed: false })).go()).toBe(false)
    const record = photo()
    const { go, deps } = setup(record)
    deps.generation.mockReturnValue(renderSignature(record))
    expect(await go()).toBe(true)
    expect(storage.readAsset).not.toHaveBeenCalled()
  })

  it("leases its renderer by the user's GPU preference and releases it on dispose", () => {
    const { thumbnail } = setup(photo())
    expect(leaseOptions.at(-1)!.preference()).toBe("auto")
    thumbnail.dispose()
    expect(lease.dispose).toHaveBeenCalledTimes(1)
  })
})
