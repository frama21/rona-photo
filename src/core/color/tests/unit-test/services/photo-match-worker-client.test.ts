/** The main-thread side of the photo-match worker, against a scripted fake Worker. */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { fitPhotoPixels } from "../../../profiles/helpers/photo-blocks.helpers"
import { runPhotoFit } from "../../../profiles/services/photo-match-worker-client.service"
import { PHOTO_FIT_TIMEOUT_MS } from "../../../profiles/constants/photo-match.constants"
import type { PhotoFitInput } from "../../../profiles/types/photo-match.types"

/** A preview of another picture than the grey image: the local fit finds nothing to do or a result, never throws. */
const input = (): PhotoFitInput => ({
  linear: {
    width: 8,
    height: 8,
    data: new Uint16Array(256),
    color: { camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1], asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }
  },
  blocks: new Uint8ClampedArray(256 * 144 * 4),
  fine: new Uint8ClampedArray(128 * 72 * 4)
})

const terminate = vi.fn()

/**
 * Installs a Worker that answers a job with a script.
 * @param answer - What happens after a job is posted.
 */
function fakeWorker(answer: (w: { onmessage?: (e: unknown) => void; onerror?: () => void }) => void): void {
  stubGlobal(
    "Worker",
    class {
      onmessage?: (e: unknown) => void
      onerror?: () => void
      postMessage = () => queueMicrotask(() => answer(this))
      terminate = terminate
    }
  )
}

afterEach(() => {
  unstubAllGlobals()
  vi.clearAllMocks()
})

describe("runPhotoFit", () => {
  const sent = { match: null, monochrome: true }

  it("returns the worker's result and ends the worker", async () => {
    fakeWorker(w => w.onmessage?.({ data: { type: "result", result: sent } }))
    expect(await runPhotoFit(input(), fitPhotoPixels)).toBe(sent as never)
    expect(terminate).toHaveBeenCalled()
  })

  it("fits on the main thread without a Worker", async () => {
    stubGlobal("Worker", undefined)
    expect(await runPhotoFit(input(), fitPhotoPixels)).toBeNull()
  })

  it("fits on the main thread when the worker reports an error", async () => {
    fakeWorker(w => w.onmessage?.({ data: { type: "error", message: "x" } }))
    expect(await runPhotoFit(input(), fitPhotoPixels)).toBeNull()
    expect(terminate).toHaveBeenCalled()
  })

  it("fits on the main thread when the worker cannot load", async () => {
    fakeWorker(w => w.onerror?.())
    expect(await runPhotoFit(input(), fitPhotoPixels)).toBeNull()
  })

  it("fits on the main thread when the worker never answers", async () => {
    fakeWorker(() => {})
    vi.useFakeTimers()
    const result = runPhotoFit(input(), fitPhotoPixels)
    vi.advanceTimersByTime(PHOTO_FIT_TIMEOUT_MS)
    vi.useRealTimers()
    expect(await result).toBeNull()
    expect(terminate).toHaveBeenCalled()
  })
})
