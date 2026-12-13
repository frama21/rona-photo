/** The warm-up waits while the tab is hidden: nobody is looking at the result and a background tab only burns battery. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

const warmEditSource = vi.fn(async (..._a: unknown[]) => true)
vi.mock("@/shared/services/processing/services/preview-loader.service", () => ({
  warmEditSource: (...a: unknown[]) => warmEditSource(...a)
}))

import { useAppStore } from "@/app/stores"
import { warmLinearCaches, stopWarmup } from "@/shared/services/processing/services/warmup.service"
import { WARMUP_BUSY_RETRY_MS } from "@/shared/services/processing/constants/preview-loader.constants"

let visibility: DocumentVisibilityState = "visible"

describe("warmLinearCaches", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    warmEditSource.mockClear()
    visibility = "visible"
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility)
    useAppStore.setState(useAppStore.getInitialState(), true)
    useAppStore.getState().catalog.setProject({
      id: "p",
      name: "P",
      mode: "directory",
      images: [{ id: "a", fileName: "a.CR2", isRaw: true, editSettings: {}, masks: [] }]
    } as never)
  })
  afterEach(() => {
    stopWarmup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("does not decode while the tab is hidden, and resumes when it is shown again", async () => {
    visibility = "hidden"
    warmLinearCaches(["a"])
    await vi.advanceTimersByTimeAsync(WARMUP_BUSY_RETRY_MS * 5)
    expect(warmEditSource).not.toHaveBeenCalled()

    visibility = "visible"
    await vi.advanceTimersByTimeAsync(WARMUP_BUSY_RETRY_MS * 2)
    expect(warmEditSource).toHaveBeenCalledTimes(1)
  })
})
