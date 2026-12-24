/** The high-precision decode as `decodeImageFile` sees it, with the codec worker's own handler behind a fake Worker. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { decodeImageFile, UnsupportedFormatError } from "../../../decode/services/decode-image.service"
import { handleCodecRequest } from "../../../decode/services/codec-worker.service"
import type { CodecReply, CodecRequest } from "../../../decode/types"
import { tiffFile, type TiffSpec } from "../helpers/tiff-builder"

const jobs: CodecRequest[] = []
class Worker {
  onmessage?: (e: { data: CodecReply }) => void
  postMessage(request: CodecRequest) {
    jobs.push(request)
    void handleCodecRequest(request).then(r => this.onmessage!({ data: r.reply }))
  }
  terminate() {}
}

const native = vi.fn()
beforeEach(() => {
  jobs.length = 0
  native.mockReset()
  native.mockImplementation(async (src: { width?: number; height?: number }) => ({
    width: src.width ?? 7,
    height: src.height ?? 5,
    from: src
  }))
  stubGlobal("Worker", Worker)
  stubGlobal("createImageBitmap", native)
  stubGlobal(
    "ImageData",
    class {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number
      ) {}
    }
  )
})
afterEach(() => {
  unstubAllGlobals()
  vi.restoreAllMocks()
})

const spec: TiffSpec = { width: 4, height: 2, samples: Array.from({ length: 24 }, (_, i) => i * 2000) }
const tiff = (over: Partial<TiffSpec> = {}) => new File([tiffFile({ ...spec, ...over })], "a.tif")
const fixture = async (name: string, as: string) =>
  new File([await Bun.file(`src/test/fixtures/photo-formats/${name}`).arrayBuffer()], as)

describe("decodeImageFile with more than 8 bits", () => {
  it("returns the half-float image at the size asked for, with its bitmap", async () => {
    const out = await decodeImageFile(tiff(), "full", 2)
    expect(out).toMatchObject({ width: 2, height: 1, fullWidth: 4, fullHeight: 2 })
    expect(out.display).toMatchObject({ kind: "display", width: 2, height: 1 })
    expect(jobs.map(j => j.type)).toEqual(["decode"])
  })

  it("leaves an 8-bit TIFF on its old path, without a worker", async () => {
    const out = await decodeImageFile(tiff({ bits: 8, samples: new Array(24).fill(9) }))
    expect(out.display).toBeUndefined()
    expect(jobs).toEqual([])
  })

  it("falls back when the worker finds nothing to add", async () => {
    const out = await decodeImageFile(tiff({ tags: { 284: 2 } }))
    expect(out.display).toBeUndefined()
    expect(out.width).toBe(4)
    expect(jobs).toHaveLength(1)
  })

  it("lets the browser convert a colour space not understood here, when it can", async () => {
    const out = await decodeImageFile(await fixture("jp2/rgb8.jp2", "a.jp2"))
    expect(out.display).toBeUndefined()
    expect([out.width, out.height]).toEqual([32, 24])
  })

  it("tries the browser first for a JPEG XL import, and RONA's decoder first for editing", async () => {
    const jxl = await fixture("jxl/ramp16.jxl", "a.jxl")
    expect((await decodeImageFile(jxl, "import")).width).toBe(7)
    expect(jobs).toEqual([])
    expect((await decodeImageFile(jxl, "full")).display).toMatchObject({ width: 256, height: 256 })
    native.mockRejectedValueOnce(new Error("no JPEG XL here"))
    expect((await decodeImageFile(jxl, "import", 64)).display).toMatchObject({ width: 64, height: 64 })
  })

  it("reports a damaged file as unsupported", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    native.mockRejectedValue(new Error("bad"))
    await expect(decodeImageFile(new File([new Uint8Array(64)], "a.jp2"))).rejects.toBeInstanceOf(
      UnsupportedFormatError
    )
  })

  it("passes an abort on instead of falling back", async () => {
    const abort = new AbortController()
    abort.abort()
    await expect(decodeImageFile(tiff(), "full", undefined, { signal: abort.signal })).rejects.toHaveProperty(
      "name",
      "AbortError"
    )
    expect(native).not.toHaveBeenCalled()
  })
})
