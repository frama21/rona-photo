import { afterEach, describe, expect, it, vi } from "vitest"
import { disposeExportWorker, exportPhotoInWorker } from "../../../services/export-worker-client.service"
import { ExportPhotoError } from "../../../services/export-photo-error.service"
import type { PhotoExportJob } from "../../../types/export-job.types"

/** A stand-in export worker: answers the probe, then scripts one photo. */
class FakeWorker {
  static script: "ok" | "fail" | "crash" | "hang" = "ok"
  static photos = 0
  static last: FakeWorker | null = null
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  terminated = false
  cancelled: number[] = []
  constructor() {
    FakeWorker.last = this
  }
  /**
   * Handles a message from the client.
   * @param msg - The message.
   */
  postMessage(msg: { type: string; id: number }) {
    const reply = (data: unknown) => queueMicrotask(() => this.onmessage?.({ data } as MessageEvent))
    if (msg.type === "probe") return reply({ type: "probe", id: msg.id, canRender: true })
    if (msg.type === "cancel") return void this.cancelled.push(msg.id)
    FakeWorker.photos++
    if (FakeWorker.script === "hang") return
    if (FakeWorker.script === "crash") return queueMicrotask(() => this.onerror?.())
    reply({ type: "progress", id: msg.id, band: 1, bands: 2 })
    reply({ type: "phase", id: msg.id, event: { phase: "decode", at: 0, durationMs: 5 } })
    if (FakeWorker.script === "fail") reply({ type: "result", id: msg.id, error: "memory" })
    else
      reply({ type: "result", id: msg.id, result: { file: new Blob(["x"]), width: 1, height: 1, backend: "cpu" } })
  }
  /** Stops the worker. */
  terminate() {
    this.terminated = true
  }
}

const job = {} as PhotoExportJob

afterEach(() => {
  disposeExportWorker()
  vi.unstubAllGlobals()
  FakeWorker.script = "ok"
})

describe("export worker client", () => {
  it("runs a photo in the worker with progress and phase callbacks", async () => {
    vi.stubGlobal("Worker", FakeWorker)
    vi.stubGlobal("OffscreenCanvas", class {})
    const onProgress = vi.fn()
    const onPhase = vi.fn()
    const run = exportPhotoInWorker(job, [], { onProgress, onPhase })
    const result = await run.done
    expect(result.backend).toBe("cpu")
    expect(onProgress).toHaveBeenCalledWith({ band: 1, bands: 2 })
    expect(onPhase).toHaveBeenCalledWith(expect.objectContaining({ phase: "decode" }))
    run.cancel()
    expect(FakeWorker.last!.cancelled).toHaveLength(1)
  })

  it("rejects with the pipeline's reason code", async () => {
    vi.stubGlobal("Worker", FakeWorker)
    vi.stubGlobal("OffscreenCanvas", class {})
    FakeWorker.script = "fail"
    await expect(
      exportPhotoInWorker(job, [], { onProgress: vi.fn(), onPhase: vi.fn() }).done
    ).rejects.toMatchObject({
      code: "memory"
    })
  })

  it("fails the photo when the worker dies, then respawns for the next one", async () => {
    vi.stubGlobal("Worker", FakeWorker)
    vi.stubGlobal("OffscreenCanvas", class {})
    FakeWorker.script = "crash"
    const first = FakeWorker.last
    await expect(
      exportPhotoInWorker(job, [], { onProgress: vi.fn(), onPhase: vi.fn() }).done
    ).rejects.toMatchObject({
      code: "crashed"
    })
    FakeWorker.script = "ok"
    await exportPhotoInWorker(job, [], { onProgress: vi.fn(), onPhase: vi.fn() }).done
    expect(FakeWorker.last).not.toBe(first)
  })

  it("6: releasing the worker settles the photos that still wait for it", async () => {
    vi.stubGlobal("Worker", FakeWorker)
    vi.stubGlobal("OffscreenCanvas", class {})
    FakeWorker.script = "hang"
    const run = exportPhotoInWorker(job, [], { onProgress: vi.fn(), onPhase: vi.fn() })
    const settled = run.done.catch(e => e.code)
    await new Promise(r => setTimeout(r))
    disposeExportWorker()
    expect(await Promise.race([settled, new Promise(r => setTimeout(() => r("still waiting"), 50))])).toBe(
      "cancelled"
    )
  })

  it("6: a cancel before the worker has started stops the photo", async () => {
    vi.stubGlobal("Worker", FakeWorker)
    vi.stubGlobal("OffscreenCanvas", class {})
    FakeWorker.photos = 0
    const run = exportPhotoInWorker(job, [], { onProgress: vi.fn(), onPhase: vi.fn() })
    run.cancel()
    await expect(run.done).rejects.toMatchObject({ code: "cancelled" })
    expect(FakeWorker.photos).toBe(0)
  })

  it("is unavailable when the worker cannot even be constructed", async () => {
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          throw new Error("csp")
        }
      }
    )
    vi.stubGlobal("OffscreenCanvas", class {})
    await expect(
      exportPhotoInWorker(job, [], { onProgress: vi.fn(), onPhase: vi.fn() }).done
    ).rejects.toMatchObject({
      code: "unavailable"
    })
  })

  it("refuses without a worker instead of rendering on the main thread", async () => {
    vi.stubGlobal("Worker", undefined)
    const err = await exportPhotoInWorker(job, [], { onProgress: vi.fn(), onPhase: vi.fn() }).done.catch(e => e)
    expect(err).toBeInstanceOf(ExportPhotoError)
    expect(err.code).toBe("unavailable")
  })
})
