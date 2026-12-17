/** Running an enhancement in the background: status bar progress, cancel, and what the user is told at the end. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../test/store-test-utils"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"
import type { BatchEnhanceResult, BatchRunOptions } from "@/core/ai"

const enhanceImages = vi.fn<(...a: unknown[]) => Promise<BatchEnhanceResult>>()
await mockModule("@/shared/services/enhance/services", () => ({ enhanceImages }))
const isModelAvailable = vi.fn<(name: string) => Promise<boolean>>()
await mockModule("@/core/ai", () => ({ isModelAvailable }))

import { useAppStore } from "@/app/stores"
import { executeEnhancement, probeModel } from "@/shared/services/enhance/helpers/enhance-run.helpers"

const done = (over: Partial<BatchEnhanceResult> = {}): BatchEnhanceResult => ({
  succeeded: ["a"],
  failed: 0,
  modelMissing: false,
  cancelled: false,
  ...over
})
const run = () =>
  executeEnhancement(
    useAppStore.getState().catalog.images,
    { kind: "denoise", strength: 50 } as never,
    "duplicate"
  )
const operation = () => useAppStore.getState().status.operations[0]
const toasts = () => getSnapshot()

beforeEach(() => {
  enhanceImages.mockReset()
  resetStore(["a", "b"])
  useAppStore.getState().catalog.selectImage("b")
})
afterEach(() => toasts().forEach(t => dismissToast(t.id)))

describe("executeEnhancement", () => {
  it("completes the status bar operation, selects the first new photo and says it is complete", async () => {
    enhanceImages.mockResolvedValueOnce(done())
    await run()
    expect(operation().state).toBe("done")
    expect(useAppStore.getState().catalog.activeImageId).toBe("a")
    expect(toasts()[0]).toMatchObject({ type: "success", title: "Enhancement complete", description: undefined })
  })

  it("counts the photos, and reports the ones that failed", async () => {
    enhanceImages.mockResolvedValueOnce(done({ succeeded: ["a", "b", "c"] }))
    await run()
    expect(toasts()[0]).toMatchObject({ type: "success", title: "Enhanced 3 photos" })
    enhanceImages.mockResolvedValueOnce(done({ succeeded: ["a", "gone"], failed: 2 }))
    await run()
    expect(toasts().at(-1)).toMatchObject({ type: "info", title: "Enhanced 2 photos", description: "2 failed" })
  })

  it("keeps the selection when the first new photo is not in the catalog", async () => {
    enhanceImages.mockResolvedValueOnce(done({ succeeded: ["gone"] }))
    await run()
    expect(useAppStore.getState().catalog.activeImageId).toBe("b")
  })

  it("shows the progress with the name of the photo being enhanced", async () => {
    enhanceImages.mockImplementationOnce(async (...args: unknown[]) => {
      const options = args[3] as BatchRunOptions
      options.onProgress?.(0.5, "IMG_1.CR3")
      expect(operation()).toMatchObject({ progress: 50, label: "Enhancing IMG_1.CR3…" })
      options.onProgress?.(0.75, "")
      expect(operation().progress).toBe(75)
      expect(operation().label).toBe("Enhancing IMG_1.CR3…")
      return done()
    })
    await run()
  })

  it("reports what was done when the user cancelled from the status bar", async () => {
    enhanceImages.mockImplementationOnce(async (...args: unknown[]) => {
      const { signal } = args[3] as BatchRunOptions
      expect(signal?.aborted).toBe(false)
      useAppStore.getState().status.cancelOperation(operation().id)
      expect(signal?.aborted).toBe(true)
      return done({ succeeded: ["a"], cancelled: true })
    })
    await run()
    expect(toasts()[0]).toMatchObject({
      type: "info",
      title: "Enhancement cancelled",
      description: "1 done before cancelling."
    })
    enhanceImages.mockResolvedValueOnce(done({ succeeded: [], cancelled: true }))
    await run()
    expect(toasts().at(-1)).toMatchObject({ title: "Enhancement cancelled", description: undefined })
  })

  it("explains which model is missing and fails the operation", async () => {
    enhanceImages.mockResolvedValueOnce(done({ succeeded: [], modelMissing: true, modelName: "denoise-v2" }))
    await run()
    expect(operation().state).toBe("error")
    expect(toasts()[0]).toMatchObject({
      type: "error",
      title: "AI model not installed",
      description: "Add denoise-v2.onnx to /models/ to enable this enhancement."
    })
  })

  it("reports an enhancement that throws, and forgets its cancel callback", async () => {
    enhanceImages.mockRejectedValueOnce(new Error("out of memory"))
    await run()
    expect(operation()).toMatchObject({ state: "error" })
    expect(toasts()[0]).toMatchObject({ type: "error", title: "Enhancement failed", description: "out of memory" })
    // The finished operation has no canceller left to run: cancelling it again is harmless
    expect(() => useAppStore.getState().status.cancelOperation(operation().id)).not.toThrow()
  })
})

describe("probeModel", () => {
  it("asks whether the model is available on this device or the server", async () => {
    isModelAvailable.mockResolvedValueOnce(true)
    expect(await probeModel("denoise-v2")).toBe(true)
    expect(isModelAvailable).toHaveBeenCalledWith("denoise-v2")
  })
})
