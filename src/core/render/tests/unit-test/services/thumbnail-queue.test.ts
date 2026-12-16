/** The thumbnail queue runs on the callbacks it is handed: it names its project and records the new generation. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

const writeAsset = vi.fn(async (..._a: unknown[]) => undefined)
const deleteThumbGeneration = vi.fn(async (..._a: unknown[]) => undefined)
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: async () => new Blob(["preview"]),
    writeAsset: (...a: unknown[]) => writeAsset(...a),
    deleteThumbGeneration: (...a: unknown[]) => deleteThumbGeneration(...a)
  }
}))
vi.mock("@/core/render/services/renderer-lease.service", () => ({
  createRendererLease: () => ({
    canvas: {},
    acquire: async () => ({ isAvailable: true, snapshot: async () => ({ close: vi.fn() }) }),
    peek: () => null,
    dispose: vi.fn()
  })
}))
const render = vi.fn(async (..._a: unknown[]) => undefined)
vi.mock("@/core/render/services/record-render.service", () => ({
  renderRecordToCanvas: (...a: unknown[]) => render(...a)
}))
vi.mock("@/core/codecs/decode/helpers/thumbnail-generator.helpers", () => ({
  generateThumbnails: async () => [{ name: "sm", blob: new Blob(["t"]) }]
}))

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
  vi.stubGlobal("createImageBitmap", async () => ({ close: vi.fn() }))
})
afterEach(() => vi.unstubAllGlobals())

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
    await vi.waitFor(() => expect(deps.setGeneration).toHaveBeenCalledOnce())
  })

  it("is current when the signature on disk is the record's", () => {
    const { record, queue } = setup()
    expect(queue.isCurrent(record, renderSignature(record))).toBe(true)
    expect(queue.isCurrent(record)).toBe(false)
  })
})
