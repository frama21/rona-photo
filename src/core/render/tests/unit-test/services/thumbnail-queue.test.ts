/** The thumbnail queue runs on the callbacks it is handed: it names its project and records the new generation. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { advanceTimers, waitUntil } from "@/test/wait"

const writeAsset = vi.fn(async (..._a: unknown[]) => undefined)
const deleteThumbGeneration = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: async () => new Blob(["preview"]),
    writeAsset: (...a: unknown[]) => writeAsset(...a),
    deleteThumbGeneration: (...a: unknown[]) => deleteThumbGeneration(...a)
  }
}))
await mockModule("@/core/render/services/renderer-lease.service", () => ({
  createRendererLease: () => ({
    canvas: {},
    acquire: async () => ({ isAvailable: true, snapshot: async () => ({ close: vi.fn() }) }),
    peek: () => null,
    dispose: vi.fn()
  })
}))
const render = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/core/render/services/record-render.service", () => ({
  renderRecordToCanvas: (...a: unknown[]) => render(...a)
}))
await mockModule("@/core/codecs/decode/helpers/thumbnail-generator.helpers", () => ({
  generateThumbnails: async () => [{ name: "sm", blob: new Blob(["t"]) }]
}))

import { markRawDecodeFailed } from "../../../../codecs/decode/services/raw-failures.service"
import { ThumbnailQueue } from "../../../services/thumbnail-queue.service"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { renderSignature } from "../../../../entities/image-record/services/render-signature.service"
import { type ImageRecord } from "../../../../entities/image-record/types/image-record.types"

const image = () => {
  const editSettings = createDefaultEditSettings()
  editSettings.exposure = 1
  return { id: "a", isRaw: false, processed: true, editSettings, masks: [] } as unknown as ImageRecord
}

/** A queue over one open project "p". */
function setup() {
  const record = image()
  const deps = {
    projectId: () => "p" as string | null,
    record: () => record,
    generation: () => "old" as string | undefined,
    setGeneration: vi.fn(),
    gpuPreference: () => "auto" as const,
    busy: () => false,
    constrained: () => false,
    loadLinear: async () => null,
    storeLook: async () => false,
    warm: vi.fn(async () => true)
  }
  return { record, deps, queue: new ThumbnailQueue(deps) }
}

beforeEach(() => {
  vi.clearAllMocks()
  stubGlobal("createImageBitmap", async () => ({ close: vi.fn() }))
})
afterEach(() => unstubAllGlobals())

describe("ThumbnailQueue", () => {
  it("renders for its project, records the signature and retires the old generation", async () => {
    const { record, deps, queue } = setup()
    expect(await queue.renderNow(record)).toBe(true)
    expect(render.mock.calls[0][4]).toMatchObject({ projectId: "p" })
    expect(writeAsset.mock.calls[0][0]).toBe("p")
    expect(deps.setGeneration).toHaveBeenCalledWith("a", renderSignature(record))
    expect(deleteThumbGeneration).toHaveBeenCalledWith("p", "a.old.jpg")
  })

  it("drains a requested photo when nothing else runs", async () => {
    const { record, deps, queue } = setup()
    queue.request(record)
    await waitUntil(() => expect(deps.setGeneration).toHaveBeenCalledTimes(1))
  })

  it("stops waiting for the camera look of a RAW that cannot be decoded", () => {
    const { queue } = setup()
    const record = { ...image(), id: "gone", isRaw: true, processVersion: 2 } as ImageRecord
    expect(queue.isCurrent(record, renderSignature(record))).toBe(false)
    markRawDecodeFailed("gone")
    expect(queue.isCurrent(record, renderSignature(record))).toBe(true)
  })

  it("is current when the signature on disk is the record's", () => {
    const { record, queue } = setup()
    expect(queue.isCurrent(record, renderSignature(record))).toBe(true)
    expect(queue.isCurrent(record)).toBe(false)
  })
})

describe("the queue of visible photos", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const run = (ms = 100) => advanceTimers(ms)

  it("waits while an import or export is busy", async () => {
    const { record, deps, queue } = setup()
    let busy = true
    deps.busy = () => busy
    queue.request(record)
    await run(600)
    expect(render).not.toHaveBeenCalled()
    busy = false
    await run(600)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it("drops a photo scrolled away before its turn, but not one still referenced or pinned", async () => {
    const { record, queue } = setup()
    queue.request(record)
    queue.release("a")
    queue.release("a") // nothing left to release
    await run()
    expect(render).not.toHaveBeenCalled()

    queue.request(record)
    queue.request(record) // a second cell
    queue.release("a")
    await run()
    expect(render).toHaveBeenCalledTimes(1)

    queue.request(record)
    queue.request(record, true)
    queue.release("a")
    queue.release("a")
    await run()
    expect(render).toHaveBeenCalledTimes(2)
  })

  it("retries a failed render with a backoff, then gives up until the photo is invalidated", async () => {
    const { record, queue } = setup()
    render.mockRejectedValue(new Error("lost context"))
    queue.request(record)
    await run()
    expect(render).toHaveBeenCalledTimes(1)
    queue.request(record) // still backing off
    await run()
    expect(render).toHaveBeenCalledTimes(1)
    await run(2000)
    expect(render).toHaveBeenCalledTimes(2)
    await run(8000)
    expect(render).toHaveBeenCalledTimes(3)
    await run(60_000)
    queue.request(record)
    await run()
    expect(render).toHaveBeenCalledTimes(3)
    render.mockResolvedValue(undefined)
    queue.invalidate(record)
    await run()
    expect(render).toHaveBeenCalledTimes(4)
  })

  it("forgets everything on dispose", async () => {
    const { record, queue } = setup()
    queue.request(record)
    queue.dispose()
    await run()
    expect(render).not.toHaveBeenCalled()
  })

  it("leaves a RAW that needs its linear source until new pixels invalidate it", async () => {
    const { record, deps, queue } = setup()
    Object.assign(record, { isRaw: true, processVersion: 2, processed: false })
    const loadLinear = vi.fn(async () => null)
    deps.loadLinear = loadLinear
    queue.request(record)
    await run()
    queue.request(record)
    await run()
    expect(loadLinear).toHaveBeenCalledTimes(1)
    expect(deps.warm).not.toHaveBeenCalled()
    queue.invalidate(record)
    await run()
    expect(loadLinear).toHaveBeenCalledTimes(2)
  })
})
