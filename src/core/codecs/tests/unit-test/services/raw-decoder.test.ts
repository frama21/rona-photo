/** How the RAW decoder drives a LibRaw worker: settings, outputs, and giving up instead of hanging. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { advanceTimers, waitUntil } from "@/test/wait"
import { FULL_TIMEOUT_MS, IMPORT_TIMEOUT_MS } from "../../../decode/constants"

const lib = {
  instances: [] as { worker: EventTarget; disposed: boolean; settings?: Record<string, unknown> }[],
  meta: undefined as Record<string, unknown> | undefined,
  hang: false,
  thumb: undefined as unknown,
  info: undefined as unknown,
  strips: [] as unknown[],
  rowCalls: [] as number[][]
}
await mockModule("@/core/codecs/decode/vendor/libraw/index.js", () => ({
  default: class {
    worker = new EventTarget()
    disposed = false
    settings?: Record<string, unknown>
    constructor() {
      lib.instances.push(this)
    }
    async open(_bytes: Uint8Array, settings: Record<string, unknown>) {
      this.settings = settings
      if (lib.hang) await new Promise(() => undefined)
    }
    async metadata() {
      return lib.meta
    }
    async thumbnailData() {
      return lib.thumb
    }
    async imageData() {
      return { bits: 16, width: 40, height: 20, colors: 3, data: new Uint16Array(40 * 20 * 3).fill(30000) }
    }
    async runFn(name: string, ...args: number[]) {
      if (name === "process") return lib.info
      if (name === "develop") return this.imageData()
      lib.rowCalls.push(args)
      return lib.strips.shift()
    }
    dispose() {
      this.disposed = true
    }
  }
}))
const render = vi.fn()
await mockModule("@/core/render/services/display-render.service", () => ({ renderDisplayBitmap: render }))

const bitmaps: { width: number; height: number; close: () => void }[] = []
const createBitmap = vi.fn()

beforeEach(() => {
  resetModules()
  Object.assign(lib, {
    instances: [],
    meta: undefined,
    hang: false,
    thumb: undefined,
    info: undefined,
    strips: [],
    rowCalls: []
  })
  render.mockReset().mockImplementation(async (linear: { width: number }) => ({ rendered: linear.width }))
  bitmaps.length = 0
  createBitmap.mockReset().mockImplementation(async () => bitmaps.shift())
  stubGlobal("createImageBitmap", createBitmap)
  stubGlobal("Worker", class {})
})
afterEach(() => {
  vi.useRealTimers()
  unstubAllGlobals()
})

const load = () => import("../../../decode/services/raw-decoder.service")
const file = () => new File([new Uint8Array(8)], "a.cr2")
const bitmap = (width: number, height: number) => ({ width, height, close: vi.fn() })

const PREVIEW_META = {
  width: 6000,
  height: 4000,
  camera_make: "Canon",
  thumb_format: "jpeg",
  thumb_width: 1620,
  thumb_height: 1080
}
const JPEG = { format: "jpeg", data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0]) }

describe("decodeRawForImport", () => {
  it("uses the embedded preview, scaled to the wanted size, with the sensor size and EXIF", async () => {
    lib.meta = PREVIEW_META
    lib.thumb = JPEG
    const full = bitmap(1620, 1080)
    const small = bitmap(810, 540)
    bitmaps.push(full, small)
    const { decodeRawForImport } = await load()
    const out = await decodeRawForImport(file(), 810)
    expect(out).toMatchObject({ fullWidth: 6000, fullHeight: 4000, fromEmbeddedPreview: true })
    expect(out.bitmap).toBe(small)
    expect(out.exif.camera).toBe("Canon")
    expect(out.rawColor).toBeDefined()
    expect(createBitmap.mock.calls[1][1]).toMatchObject({ resizeWidth: 810, resizeHeight: 540 })
    expect(full.close).toHaveBeenCalled()
    expect(lib.instances[0]).toMatchObject({ disposed: true, settings: { halfSize: true } })
    expect(render).not.toHaveBeenCalled()
  })

  it("rejects and releases a preview that turns out too small", async () => {
    lib.meta = PREVIEW_META
    lib.thumb = JPEG
    const tiny = bitmap(512, 384)
    bitmaps.push(tiny)
    const { decodeRawForImport } = await load()
    await expect(decodeRawForImport(file())).rejects.toThrow("preview too small")
    expect(tiny.close).toHaveBeenCalled()
  })

  it("demosaics at half size without a preview and doubles it when LibRaw reports no sensor size", async () => {
    const { decodeRawForImport } = await load()
    const out = await decodeRawForImport(file(), 20)
    expect(render.mock.calls[0][0]).toMatchObject({ width: 20, height: 10 })
    expect<unknown>(out.bitmap).toEqual({ rendered: 20 })
    expect(out).toMatchObject({ fullWidth: 80, fullHeight: 40, fromEmbeddedPreview: false, exif: {} })
  })

  it("prefers LibRaw's sensor size for a demosaiced import", async () => {
    lib.meta = { width: 81, height: 41 }
    const { decodeRawForImport } = await load()
    expect(await decodeRawForImport(file())).toMatchObject({ fullWidth: 81, fullHeight: 41 })
  })
})

describe("decodeRawFull", () => {
  it("demosaics with AHD and returns the linear image with its display rendering", async () => {
    lib.meta = { width: 6000, height: 4000 }
    const { decodeRawFull } = await load()
    const out = await decodeRawFull(file())
    expect(lib.instances[0]).toMatchObject({ disposed: true, settings: { userQual: 3, outputBps: 16 } })
    expect(out.linear).toMatchObject({ kind: "linear", width: 40, height: 20 })
    expect(out.rawColor).toBe(out.linear!.color)
    expect(render).toHaveBeenCalledWith(out.linear)
    expect(out).toMatchObject({ fullWidth: 6000, fullHeight: 4000, fromEmbeddedPreview: false })
  })

  it("takes the decoded size when LibRaw reports none", async () => {
    const { decodeRawFull, decodeRawHalfLinear } = await load()
    expect(await decodeRawFull(file(), 10)).toMatchObject({ fullWidth: 10, fullHeight: 5 })
    expect(await decodeRawHalfLinear(file(), 10)).toMatchObject({ fullWidth: 80, fullHeight: 40 })
  })
})

describe("decodeRawStrips", () => {
  const strip = (row0: number, rows: number) => ({ row0, rows, data: new Uint16Array([row0]) })

  it("reports size and colour first, then hands every strip over in order", async () => {
    lib.meta = { camera_model: "X100" }
    lib.info = { bits: 16, colors: 3, width: 4, height: 5 }
    lib.strips = [strip(0, 2), strip(2, 2), strip(4, 1)]
    const events: unknown[] = []
    const { decodeRawStrips } = await load()
    await decodeRawStrips(
      file(),
      async info =>
        void events.push({
          width: info.width,
          height: info.height,
          colors: info.colors,
          camera: info.exif.camera
        }),
      async (row0, rows, data) => void events.push([row0, rows, data[0]]),
      2
    )
    expect(events).toEqual([{ width: 4, height: 5, colors: 3, camera: "X100" }, [0, 2, 0], [2, 2, 2], [4, 1, 4]])
    expect(lib.rowCalls).toEqual([
      [0, 2],
      [2, 2],
      [4, 2]
    ])
    expect(lib.instances[0].disposed).toBe(true)
  })

  it.each([
    ["nothing", undefined],
    ["8-bit output", { bits: 8, colors: 3, width: 1, height: 1 }],
    ["4 channels", { bits: 16, colors: 4, width: 1, height: 1 }]
  ])("rejects when processing yields %s", async (_name, info) => {
    lib.info = info
    const onStart = vi.fn()
    const { decodeRawStrips } = await load()
    await expect(decodeRawStrips(file(), onStart, vi.fn(), 2)).rejects.toThrow("no 16-bit image data")
    expect(onStart).not.toHaveBeenCalled()
  })

  it("rejects when the rows stop early", async () => {
    lib.info = { bits: 16, colors: 1, width: 1, height: 4 }
    lib.strips = [strip(0, 2)]
    const onStrip = vi.fn()
    const { decodeRawStrips } = await load()
    await expect(decodeRawStrips(file(), vi.fn(), onStrip, 2)).rejects.toThrow("stopped before the last row")
    expect(onStrip).toHaveBeenCalledTimes(1)
    expect(lib.instances[0].disposed).toBe(true)
  })
})

describe("a LibRaw worker that never answers", () => {
  /** Starts an import that hangs in `open`, and waits until it is in there. */
  async function hanging() {
    lib.hang = true
    const { decodeRawForImport } = await load()
    const result = decodeRawForImport(file()).catch((e: Error) => e)
    await waitUntil(() => expect(lib.instances[0]?.settings).toBeDefined())
    return { result, raw: lib.instances[0] }
  }

  it.each([
    ["error", "boom", "LibRaw worker crashed: boom"],
    ["error", "", "LibRaw worker crashed: unknown error"],
    ["messageerror", "", "LibRaw worker could not read a message"]
  ])("rejects on a worker %s event %j and disposes it", async (type, message, expected) => {
    const { result, raw } = await hanging()
    raw.worker.dispatchEvent(Object.assign(new Event(type), { message }))
    expect(await result).toMatchObject({ message: expected })
    expect(raw.disposed).toBe(true)
  })

  it.each([
    ["import", IMPORT_TIMEOUT_MS],
    ["full", FULL_TIMEOUT_MS]
  ])("gives up on a %s decode after %i ms", async (kind, ms) => {
    vi.useFakeTimers()
    lib.hang = true
    const api = await load()
    let error: Error | undefined
    const run = kind === "full" ? api.decodeRawFull(file()) : api.decodeRawForImport(file())
    run.catch(e => (error = e))
    // `waitUntil` polls with setTimeout, which never fires under fake timers: yield event-loop turns instead.
    for (let turns = 0; !lib.instances[0]?.settings && turns < 1000; turns++) await advanceTimers(0)
    expect(lib.instances[0]?.settings).toBeDefined()
    await advanceTimers(ms - 1000)
    expect(error).toBeUndefined()
    await advanceTimers(1000)
    expect(error?.message).toBe(`LibRaw gave no result within ${ms / 1000}s`)
    expect(lib.instances[0].disposed).toBe(true)
  })

  it("stops at once when the caller aborts", async () => {
    lib.hang = true
    const stop = new AbortController()
    const { decodeRawFull } = await load()
    const result = decodeRawFull(file(), undefined, { signal: stop.signal }).catch((e: Error) => e)
    await waitUntil(() => expect(lib.instances[0]?.settings).toBeDefined())
    stop.abort()
    expect(await result).toMatchObject({ name: "AbortError" })
    await waitUntil(() => expect(lib.instances[0].disposed).toBe(true))
  })
})

describe("where LibRaw cannot run", () => {
  it("is possible with shared memory and workers", async () => {
    expect((await load()).canDecodeRaw()).toBe(true)
  })

  it("is not without workers", async () => {
    stubGlobal("Worker", undefined)
    expect((await load()).canDecodeRaw()).toBe(false)
  })

  it("is not when shared memory is refused, and no LibRaw instance is created", async () => {
    stubGlobal("WebAssembly", {
      Memory: class {
        constructor() {
          throw new TypeError("shared memory refused")
        }
      }
    })
    const { canDecodeRaw, decodeRawForImport } = await load()
    expect(canDecodeRaw()).toBe(false)
    await expect(decodeRawForImport(file())).rejects.toThrow("needs shared WebAssembly memory")
    expect(lib.instances).toHaveLength(0)
  })
})
