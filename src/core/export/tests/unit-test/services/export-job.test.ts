import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { markRawDecodeFailed } from "../../../../codecs/decode/services/raw-failures.service"
import { buildPhotoJob } from "../../../services/export-job.service"
import type { ExportJobContext, PhotoSources } from "../../../types/export-run.types"
import type { Mask } from "../../../../entities/masks/types/masks.types"
import { makeImageRecord } from "../../../../../test/factories"

const readAsset = vi.fn()
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { readAsset: (...a: unknown[]) => readAsset(...a) }
}))

const context = (sources: Partial<PhotoSources> = {}) =>
  ({
    jobId: "job",
    projectId: "p1",
    settings: { format: "jpeg", metadata: "all", includeLocation: true },
    gpuBackend: "auto",
    hints: {},
    sources: {
      original: async () => null,
      maskBitmap: async () => null,
      lut: async () => null,
      watermark: async () => null,
      grainSeed: () => 1,
      ...sources
    }
  }) as unknown as ExportJobContext

const target = { kind: "opfs", fileName: "a.jpg" } as const

beforeEach(() => readAsset.mockReset())

describe("buildPhotoJob", () => {
  it("says how the file is to be decoded", async () => {
    readAsset.mockResolvedValue(new Blob(["p"]))
    markRawDecodeFailed("broken")
    const broken = await buildPhotoJob(makeImageRecord("broken", { isRaw: true }), context(), target)
    expect(broken.job).toMatchObject({ skipRawDecode: true, asStored: true })
    const managed = await buildPhotoJob(makeImageRecord("t", { tiffManaged: true }), context(), target)
    expect(managed.job).toMatchObject({ skipRawDecode: false, asStored: false })
  })

  it("falls back to the RAW's demosaiced preview, decoded as an image without the original's Exif", async () => {
    const preview = new Blob(["p"])
    readAsset.mockResolvedValue(preview)
    const image = makeImageRecord("a", { isRaw: true, fileName: "a.CR2" })
    const { job } = await buildPhotoJob(image, context(), target)
    expect(readAsset.mock.calls).toEqual([["p1", "previews", "a-demosaic.jpg", "preview"]])
    expect(job).toMatchObject({
      source: preview,
      sourceName: "a.jpg",
      sourceFormat: "image",
      originalForExif: null
    })
  })

  it("uses the plain preview when there is no demosaiced one", async () => {
    const preview = new Blob(["p"])
    readAsset.mockResolvedValueOnce(null).mockResolvedValueOnce(preview)
    const { job } = await buildPhotoJob(makeImageRecord("a", { isRaw: true }), context(), target)
    expect(readAsset.mock.calls.map(c => c[2])).toEqual(["a-demosaic.jpg", "a.jpg"])
    expect(job.source).toBe(preview)
  })

  it("fails as a decode error when there is neither original nor preview", async () => {
    readAsset.mockResolvedValue(null)
    await expect(buildPhotoJob(makeImageRecord("a"), context(), target)).rejects.toHaveProperty("code", "decode")
  })

  it("loads and transfers the bitmaps of AI masks that have one", async () => {
    const bitmap = {} as ImageBitmap
    const maskBitmap = vi.fn(async (ref: string) => (ref === "sky" ? bitmap : null))
    const masks = [
      { id: "1", kind: "ai-sky", bitmapRef: "sky" },
      { id: "2", kind: "ai-subject", bitmapRef: "lost" },
      { id: "3", kind: "ai-subject" },
      { id: "4", kind: "linear", bitmapRef: "sky" }
    ] as unknown as Mask[]
    const original = new Blob(["o"], { type: "image/jpeg" })
    const image = makeImageRecord("a", { masks })
    const { job, transfer } = await buildPhotoJob(
      image,
      context({ original: async () => original, maskBitmap }),
      target
    )
    expect(maskBitmap.mock.calls.map(c => c[0])).toEqual(["sky", "lost"])
    expect(job.aiMaskBitmaps).toEqual([{ id: "1", bitmap }])
    expect(transfer).toEqual([bitmap])
    expect(job.originalForExif).toBe(original)
  })
})
