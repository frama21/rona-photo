/** RAW files LibRaw cannot unpack are expanded in the codec worker before it opens them. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { buildDng } from "../helpers/dng-builder"

const lib = { opened: [] as number[], meta: {} as Record<string, unknown>, thumb: undefined as unknown }
await mockModule("@/core/codecs/decode/vendor/libraw/index.js", () => ({
  default: class {
    async open(bytes: Uint8Array) {
      lib.opened.push(bytes.length)
      // The real wrapper transfers the buffer to its worker.
      structuredClone(bytes.buffer, { transfer: [bytes.buffer as ArrayBuffer] })
    }
    async metadata() {
      return lib.meta
    }
    async thumbnailData() {
      return lib.thumb
    }
    async imageData() {
      return { bits: 16, width: 4, height: 2, colors: 3, data: new Uint16Array(24) }
    }
    async runFn(name: string, row0: number) {
      if (name === "process") return { bits: 16, colors: 3, width: 4, height: 2 }
      if (name === "develop") return this.imageData()
      return { row0, rows: 2, data: new Uint16Array(24) }
    }
    dispose() {}
  }
}))
const run = vi.fn(async (request: { buffer: ArrayBuffer }) => ({
  type: "dng",
  buffer: new ArrayBuffer(request.buffer.byteLength + 1)
}))
await mockModule("@/core/codecs/decode/services/codec-worker-client.service", () => ({ runCodecJob: run }))
await mockModule("@/core/render/services/display-render.service", () => ({
  renderDisplayBitmap: async () => ({})
}))

const dng = buildDng({ width: 2, height: 1, blocks: [new Uint8Array(4)] })
const file = () => new File([dng], "a.dng")
const load = () => import("../../../decode/services/raw-decoder.service")

beforeEach(() => {
  resetModules()
  Object.assign(lib, { opened: [], meta: {}, thumb: undefined })
  run.mockClear()
  stubGlobal("Worker", class {})
  stubGlobal("createImageBitmap", async () => ({ width: 1620, height: 1080, close() {} }))
})
afterEach(unstubAllGlobals)

describe("a DNG that needs expanding", () => {
  it.each([
    ["full", (api: Awaited<ReturnType<typeof load>>) => api.decodeRawFull(file())],
    ["half", (api: Awaited<ReturnType<typeof load>>) => api.decodeRawHalfLinear(file(), 4)],
    ["strips", (api: Awaited<ReturnType<typeof load>>) => api.decodeRawStrips(file(), vi.fn(), vi.fn(), 2)]
  ])("is expanded before LibRaw opens it (%s)", async (_name, decode) => {
    await decode(await load())
    expect(run).toHaveBeenCalledTimes(1)
    expect(run.mock.calls[0][0]).toMatchObject({ type: "expand-dng" })
    expect(lib.opened).toEqual([dng.byteLength + 1])
  })

  it("imports from the camera's JPEG without expanding", async () => {
    lib.meta = { width: 6000, height: 4000, thumb_format: "jpeg", thumb_width: 1620, thumb_height: 1080 }
    lib.thumb = { format: "jpeg", data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0]) }
    const out = await (await load()).decodeRawForImport(file())
    expect(out.fromEmbeddedPreview).toBe(true)
    expect(run).not.toHaveBeenCalled()
    expect(lib.opened).toEqual([dng.byteLength])
  })

  it("expands for import when there is no usable preview", async () => {
    const out = await (await load()).decodeRawForImport(file())
    expect(out.fromEmbeddedPreview).toBe(false)
    expect(run).toHaveBeenCalledTimes(1)
    expect(lib.opened).toEqual([dng.byteLength, dng.byteLength + 1])
  })

  it("fails when the worker answers with something else", async () => {
    run.mockResolvedValueOnce({ type: "other" } as never)
    await expect((await load()).decodeRawFull(file())).rejects.toThrow("expand")
  })
})
