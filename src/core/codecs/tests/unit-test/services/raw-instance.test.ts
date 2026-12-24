/** A file opened for the half-size decode is handed to the full decode of the same photo instead of being opened twice. */
import "@/test/node-env"
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { advanceTimers } from "@/test/wait"
import { PARKED_RAW_MS } from "../../../decode/constants"

const lib = {
  instances: [] as { disposed: boolean; settings?: Record<string, unknown>; developed: unknown[][] }[],
  failFull: undefined as Error | undefined
}
await mockModule("@/core/codecs/decode/vendor/libraw/index.js", () => ({
  default: class {
    disposed = false
    settings?: Record<string, unknown>
    developed: unknown[][] = []
    constructor() {
      lib.instances.push(this)
    }
    async open(_bytes: Uint8Array, settings: Record<string, unknown>) {
      this.settings = settings
    }
    async metadata() {
      return { width: 40, height: 20, developed: this.developed.length }
    }
    async imageData() {
      return { bits: 16, width: 40, height: 20, colors: 3, data: new Uint16Array(40 * 20 * 3) }
    }
    async runFn(name: string, half: boolean, userQual: number) {
      if (!half && lib.failFull) throw lib.failFull
      this.developed.push([name, half, userQual])
      const [width, height] = half ? [20, 10] : [40, 20]
      return { bits: 16, width, height, colors: 3, data: new Uint16Array(width * height * 3) }
    }
    dispose() {
      this.disposed = true
    }
  }
}))
await mockModule("@/core/render/services/display-render.service", () => ({
  renderDisplayBitmap: async () => ({})
}))

beforeEach(() => {
  resetModules()
  Object.assign(lib, { instances: [], failFull: undefined })
  stubGlobal("Worker", class {})
})
afterEach(() => {
  vi.useRealTimers()
  unstubAllGlobals()
})

const load = () => import("../../../decode/services/raw-decoder.service")
const file = () => new File([new Uint8Array(8)], "a.cr2")

describe("half-size then full decode", () => {
  it("opens the file once for the same photo and reads it once", async () => {
    const api = await load()
    const read = vi.fn(async () => new ArrayBuffer(8))
    const source = Object.assign(file(), { arrayBuffer: read })
    const half = await api.decodeRawHalfLinear(source, 100, { photoId: "p" })
    expect(half.linear).toMatchObject({ width: 20, height: 10 })
    expect(lib.instances[0].disposed).toBe(false)
    const full = await api.decodeRawFull(source, undefined, { photoId: "p" })
    expect(full.linear).toMatchObject({ width: 40, height: 20 })
    expect(read).toHaveBeenCalledTimes(1)
    expect(lib.instances).toHaveLength(1)
    expect(lib.instances[0]).toMatchObject({
      disposed: true,
      settings: { userQual: 3 },
      developed: [
        ["develop", true, 3],
        ["develop", false, 3]
      ]
    })
  })

  it.each([
    ["another photo", "q"],
    ["a decode without a photo", undefined]
  ])("closes the kept file when %s is decoded", async (_name, photoId) => {
    const api = await load()
    await api.decodeRawHalfLinear(file(), 100, { photoId: "p" })
    await api.decodeRawFull(file(), undefined, { photoId })
    expect(lib.instances.map(i => i.disposed)).toEqual([true, true])
    expect(lib.instances[1].developed).toEqual([])
  })

  it("closes the kept file when no full decode follows", async () => {
    const api = await load()
    vi.useFakeTimers()
    let done = false
    void api.decodeRawHalfLinear(file(), 100, { photoId: "p" }).then(() => (done = true))
    for (let turns = 0; !done && turns < 1000; turns++) await advanceTimers(0)
    expect(lib.instances[0].disposed).toBe(false)
    await advanceTimers(PARKED_RAW_MS)
    expect(lib.instances[0].disposed).toBe(true)
  })

  it("keeps nothing without a photo id", async () => {
    await (await load()).decodeRawHalfLinear(file(), 100)
    expect(lib.instances[0].disposed).toBe(true)
  })

  it("opens the file afresh when the kept one fails", async () => {
    const api = await load()
    await api.decodeRawHalfLinear(file(), 100, { photoId: "p" })
    lib.failFull = new Error("out of memory")
    expect((await api.decodeRawFull(file(), undefined, { photoId: "p" })).linear).toMatchObject({ width: 40 })
    expect(lib.instances.map(i => i.disposed)).toEqual([true, true])
  })

  it("does not start again when the kept decode was superseded", async () => {
    const api = await load()
    await api.decodeRawHalfLinear(file(), 100, { photoId: "p" })
    lib.failFull = new DOMException("superseded", "AbortError")
    await expect(api.decodeRawFull(file(), undefined, { photoId: "p" })).rejects.toThrow("superseded")
    expect(lib.instances).toHaveLength(1)
    expect(lib.instances[0].disposed).toBe(true)
  })
})
