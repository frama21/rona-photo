/** The main-thread side of the linear worker, against a scripted fake Worker. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { advanceTimers, waitUntil } from "@/test/wait"
import { PROBE_TIMEOUT_MS } from "../../../decode/constants"
import { encodeLinearCache } from "../../../../color/helpers/linear-cache-codec.helpers"
import { IDENTITY_MAT3 } from "../../../../color/constants"
import type { LinearImage, RawColor } from "../../../../color/types"
import type { LinearWorkerReply, LinearWorkerRequest } from "../../../decode/types/linear-worker.types"

const COLOR: RawColor = { camToSrgb: IDENTITY_MAT3, asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }
type Answer = (req: LinearWorkerRequest) => LinearWorkerReply | undefined

let workers: FakeWorker[] = []
let answer: Answer
let answersProbe = true

class FakeWorker {
  onmessage?: (e: { data: LinearWorkerReply }) => void
  onerror?: () => void
  sent: { req: LinearWorkerRequest; transfer: unknown[] }[] = []
  terminate = vi.fn()
  constructor() {
    workers.push(this)
  }
  postMessage(req: LinearWorkerRequest, transfer: unknown[] = []) {
    this.sent.push({ req, transfer })
    const reply =
      req.type === "probe" ? (answersProbe ? ({ type: "probe", id: req.id } as const) : undefined) : answer(req)
    if (reply) queueMicrotask(() => this.reply(reply))
  }
  reply(data: LinearWorkerReply) {
    this.onmessage?.({ data })
  }
  /** The requests after the probe. */
  get jobs() {
    return this.sent.filter(s => s.req.type !== "probe")
  }
}

beforeEach(() => {
  resetModules()
  workers = []
  answersProbe = true
  answer = () => undefined
  stubGlobal("Worker", FakeWorker)
})
afterEach(() => {
  vi.useRealTimers()
  unstubAllGlobals()
})

const load = () => import("../../../decode/services/linear-worker-client.service")
const pixels = () => ({ data: new Uint16Array([1, 2, 3]), width: 1, height: 1, colors: 3 })
const image = (): LinearImage => ({
  kind: "linear",
  width: 1,
  height: 1,
  data: new Uint16Array([0x3c00, 0x3800, 0x3400, 0x3c00]),
  color: COLOR
})
const linearReply: Answer = req => ({ type: "linear", id: req.id, image: image() })
const errorReply: Answer = req => ({ type: "error", id: req.id, message: "out of memory" })

describe("toLinearInWorker", () => {
  it("probes one worker, reuses it, and transfers the pixel buffer", async () => {
    answer = linearReply
    const { toLinearInWorker } = await load()
    const px = pixels()
    expect(await toLinearInWorker(px, COLOR, 100)).toEqual(image())
    await toLinearInWorker(pixels(), COLOR)
    expect(workers).toHaveLength(1)
    expect(workers[0].sent.map(s => s.req.type)).toEqual(["probe", "to-linear", "to-linear"])
    const [first] = workers[0].jobs
    expect(first.req).toMatchObject({ width: 1, height: 1, colors: 3, maxDim: 100, color: COLOR })
    expect(first.transfer).toEqual([px.data.buffer])
  })

  it("copies a view onto part of a larger buffer before transferring it", async () => {
    answer = linearReply
    const { toLinearInWorker } = await load()
    const whole = new Uint16Array([9, 9, 1, 2, 3, 9])
    await toLinearInWorker({ ...pixels(), data: whole.subarray(2, 5) }, COLOR)
    const [job] = workers[0].jobs
    const sent = (job.req as { data: Uint16Array }).data
    expect([...sent]).toEqual([1, 2, 3])
    expect(job.transfer).toEqual([sent.buffer])
    expect(sent.buffer).not.toBe(whole.buffer)
  })

  it("rejects with the worker's error message", async () => {
    answer = errorReply
    const { toLinearInWorker } = await load()
    await expect(toLinearInWorker(pixels(), COLOR)).rejects.toThrow("out of memory")
  })

  it("does not send an already superseded request", async () => {
    const { toLinearInWorker } = await load()
    await expect(toLinearInWorker(pixels(), COLOR, undefined, AbortSignal.abort())).rejects.toHaveProperty(
      "name",
      "AbortError"
    )
    expect(workers[0].jobs).toEqual([])
  })

  it("rejects on abort and drops the late reply", async () => {
    const stop = new AbortController()
    const { toLinearInWorker } = await load()
    const result = toLinearInWorker(pixels(), COLOR, undefined, stop.signal).catch((e: Error) => e)
    await waitUntil(() => expect(workers[0]?.jobs).toHaveLength(1))
    stop.abort()
    expect(await result).toMatchObject({ name: "AbortError" })
    expect(() => workers[0].reply(linearReply(workers[0].jobs[0].req)!)).not.toThrow()
  })

  it("fails the requests in flight when the worker crashes, and never starts another", async () => {
    const { toLinearInWorker } = await load()
    const result = toLinearInWorker(pixels(), COLOR).catch((e: Error) => e)
    await waitUntil(() => expect(workers[0]?.jobs).toHaveLength(1))
    workers[0].terminate.mockImplementation(() => {
      throw new Error("already gone")
    })
    workers[0].onerror!()
    expect(await result).toMatchObject({ message: "The linear worker crashed" })
    expect(await toLinearInWorker(pixels(), COLOR)).toBeNull()
    expect(workers).toHaveLength(1)
  })

  it("gives up on a worker that does not answer the probe", async () => {
    vi.useFakeTimers()
    answersProbe = false
    const { toLinearInWorker } = await load()
    const result = toLinearInWorker(pixels(), COLOR)
    await advanceTimers(PROBE_TIMEOUT_MS)
    expect(await result).toBeNull()
    expect(workers[0].terminate).toHaveBeenCalled()
    expect(await toLinearInWorker(pixels(), COLOR)).toBeNull()
    expect(workers).toHaveLength(1)
  })

  it("returns null, keeping the pixels, when a worker cannot be constructed", async () => {
    let tries = 0
    stubGlobal(
      "Worker",
      class {
        constructor() {
          tries++
          throw new Error("blocked by CSP")
        }
      }
    )
    const { toLinearInWorker } = await load()
    const px = pixels()
    expect(await toLinearInWorker(px, COLOR)).toBeNull()
    expect(await toLinearInWorker(px, COLOR)).toBeNull()
    expect(tries).toBe(1)
    expect([...px.data]).toEqual([1, 2, 3])
  })
})

describe("the linear cache in the worker", () => {
  const meta = { source: "half" as const }

  it("returns the worker's blob and transfers a copy, keeping the caller's pixels", async () => {
    const blob = new Blob(["cache"])
    answer = req => ({ type: "cache", id: req.id, blob })
    const { encodeLinearCacheOffThread } = await load()
    const img = image()
    expect(await encodeLinearCacheOffThread(img, meta)).toBe(blob)
    const [job] = workers[0].jobs
    const sent = (job.req as { image: LinearImage }).image
    expect(sent.data).not.toBe(img.data)
    expect(sent.data).toEqual(img.data)
    expect(job.transfer).toEqual([sent.data.buffer])
  })

  it.each([
    ["reports an error", errorReply],
    ["answers with the wrong kind", linearReply]
  ])("encodes on the main thread when the worker %s", async (_name, reply) => {
    answer = reply
    const { encodeLinearCacheOffThread } = await load()
    const out = await encodeLinearCacheOffThread(image(), meta)
    const want = await encodeLinearCache(image(), meta)
    expect(new Uint8Array(await out.arrayBuffer())).toEqual(new Uint8Array(await want.arrayBuffer()))
  })

  it("decodes in the worker, transferring the bytes in", async () => {
    answer = linearReply
    const { decodeLinearCacheOffThread } = await load()
    const buffer = new ArrayBuffer(16)
    expect(await decodeLinearCacheOffThread(buffer)).toEqual(image())
    expect(workers[0].jobs[0].transfer).toEqual([buffer])
  })

  it.each([
    ["fails", errorReply],
    ["answers with the wrong kind", ((req: LinearWorkerRequest) => ({ type: "probe", id: req.id })) as Answer]
  ])("reads as a miss when the worker %s", async (_name, reply) => {
    answer = reply
    const { decodeLinearCacheOffThread } = await load()
    expect(await decodeLinearCacheOffThread(new ArrayBuffer(16))).toBeNull()
  })
})
