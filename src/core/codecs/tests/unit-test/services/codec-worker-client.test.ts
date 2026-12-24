/** The main-thread side of the codec worker, against a scripted fake Worker. */
import "@/test/node-env"
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { advanceTimers } from "@/test/wait"
import { CODEC_TIMEOUT_MS } from "../../../decode/constants"
import { runCodecJob } from "../../../decode/services/codec-worker-client.service"
import type { CodecReply, CodecRequest } from "../../../decode/types"

let workers: FakeWorker[] = []

class FakeWorker {
  onmessage?: (e: { data: CodecReply }) => void
  onerror?: (e: { message: string }) => void
  sent: { req: CodecRequest; transfer: unknown[] }[] = []
  terminate = vi.fn()
  constructor() {
    workers.push(this)
  }
  postMessage(req: CodecRequest, transfer: unknown[]) {
    this.sent.push({ req, transfer })
  }
}

beforeEach(() => {
  workers = []
  stubGlobal("Worker", FakeWorker)
})
afterEach(() => {
  vi.useRealTimers()
  unstubAllGlobals()
})

const job = (): CodecRequest => ({ type: "expand-dng", buffer: new ArrayBuffer(4) })

describe("runCodecJob", () => {
  it("transfers the file to a worker of its own, returns the reply and ends the worker", async () => {
    const request = job()
    const result = runCodecJob(request)
    const [worker] = workers
    expect(worker.sent).toEqual([{ req: request, transfer: [request.buffer] }])
    expect(worker.terminate).not.toHaveBeenCalled()
    const buffer = new ArrayBuffer(8)
    worker.onmessage!({ data: { type: "dng", buffer } })
    expect(await result).toEqual({ type: "dng", buffer })
    expect(worker.terminate).toHaveBeenCalledTimes(1)
  })

  it("rejects with the decoder's message, and when the worker crashes", async () => {
    const failed = runCodecJob(job())
    workers[0].onmessage!({ data: { type: "error", message: "truncated" } })
    await expect(failed).rejects.toThrow("truncated")
    const crashed = runCodecJob(job())
    workers[1].onerror!({ message: "" })
    await expect(crashed).rejects.toThrow("The codec worker crashed: unknown error")
    expect(workers.every(w => w.terminate.mock.calls.length === 1)).toBe(true)
  })

  it("gives up on a decoder that never answers", async () => {
    vi.useFakeTimers()
    const hung = runCodecJob(job())
    const checked = expect(hung).rejects.toThrow("gave no result within 120s")
    await advanceTimers(CODEC_TIMEOUT_MS)
    await checked
    expect(workers[0].terminate).toHaveBeenCalledTimes(1)
  })

  it("stops the worker when the result is no longer needed, and starts none when that is already so", async () => {
    const abort = new AbortController()
    const dropped = runCodecJob(job(), abort.signal)
    abort.abort()
    await expect(dropped).rejects.toHaveProperty("name", "AbortError")
    expect(workers[0].terminate).toHaveBeenCalledTimes(1)
    await expect(runCodecJob(job(), abort.signal)).rejects.toHaveProperty("name", "AbortError")
    expect(workers).toHaveLength(1)
  })
})
