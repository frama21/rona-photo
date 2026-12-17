import { describe, it, expect, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { advanceTimers, waitUntil } from "@/test/wait"

const images = [
  { id: "warm", isRaw: true },
  { id: "cold", isRaw: true },
  { id: "bad", isRaw: true }
]
const catalog = { projectId: "p", images }
const status = { startOperation: vi.fn(), updateOperation: vi.fn(), completeOperation: vi.fn() }
await mockModule("@/app/stores", () => ({
  useAppStore: { getState: () => ({ catalog, status }) }
}))
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: vi.fn(async (_p: string, _k: string, name: string) => (name.startsWith("warm") ? new Blob() : null))
  }
}))
const loadEditSource = vi.fn(async (image: { id: string }) => (image.id === "bad" ? null : { bitmap: {} }))
await mockModule("@/shared/services/processing/services/preview-loader.service", () => ({
  loadEditSource,
  evictEditBitmap: vi.fn()
}))
const renderThumbnailNow = vi.fn(async () => true)
await mockModule("@/shared/services/processing/services/thumbnail.service", () => ({ renderThumbnailNow }))

describe("sync-refresh (Library thumbnails follow a batch sync, SRS-LIB sync)", () => {
  it("decodes a cold RAW's preview, renders every target now, and reports each photo's status", async () => {
    await import("@/shared/services/processing/services/sync-refresh.service")
    const { useSyncRefreshStore } = await import("@/shared/services/processing/stores/sync-refresh.store")
    const { emit } = await import("@/shared/events")

    emit("images-changed", { ids: ["warm", "cold", "bad"] })
    expect(useSyncRefreshStore.getState().status).toMatchObject({ cold: "pending", bad: "pending" })
    await waitUntil(() => expect(status.completeOperation).toHaveBeenCalled())

    expect(loadEditSource.mock.calls.map(c => c[0].id)).toEqual(["cold", "bad"]) // warm already has a preview
    expect(renderThumbnailNow.mock.calls.map(c => (c as unknown as [{ id: string }])[0].id)).toEqual([
      "warm",
      "cold"
    ])
    expect(useSyncRefreshStore.getState().status).toEqual({ warm: "done", cold: "done", bad: "failed" })
    expect(status.updateOperation).toHaveBeenLastCalledWith(expect.any(String), 100, "Applying sync 3/3…")
  })

  it("stops at a project switch: waiting photos are dropped and nothing is reported for the old project", async () => {
    const { stopSyncRefresh } = await import("@/shared/services/processing/services/sync-refresh.service")
    const { useSyncRefreshStore } = await import("@/shared/services/processing/stores/sync-refresh.store")
    const { emit } = await import("@/shared/events")
    useSyncRefreshStore.setState({ status: {} })
    renderThumbnailNow.mockClear()
    status.completeOperation.mockClear()
    let finish!: (ok: boolean) => void
    renderThumbnailNow.mockImplementationOnce(() => new Promise(res => (finish = res)))

    emit("images-changed", { ids: ["warm", "cold"] })
    await waitUntil(() => expect(renderThumbnailNow).toHaveBeenCalledTimes(1))
    catalog.projectId = "other"
    stopSyncRefresh()
    finish(false)
    await waitUntil(() => expect(status.completeOperation).toHaveBeenCalled())
    expect(renderThumbnailNow).toHaveBeenCalledTimes(1)
    expect(useSyncRefreshStore.getState().status).toEqual({})
  })

  it("takes the done badge off after a while, unless the photo's status moved on", async () => {
    const { useSyncRefreshStore } = await import("@/shared/services/processing/stores/sync-refresh.store")
    const { emit } = await import("@/shared/events")
    const { SYNC_DONE_BADGE_MS } = await import("@/shared/services/processing/constants")
    catalog.projectId = "p"
    useSyncRefreshStore.setState({ status: {} })
    status.completeOperation.mockClear()
    vi.useFakeTimers()
    try {
      emit("images-changed", { ids: ["warm", "cold"] })
      for (let i = 0; i < 20 && status.completeOperation.mock.calls.length === 0; i++) await advanceTimers(1)
      expect(useSyncRefreshStore.getState().status).toEqual({ warm: "done", cold: "done" })
      useSyncRefreshStore.getState().set(["cold"], "pending") // synced again meanwhile
      await advanceTimers(SYNC_DONE_BADGE_MS)
      expect(useSyncRefreshStore.getState().status).toEqual({ cold: "pending" })
    } finally {
      vi.useRealTimers()
    }
  })

  it("marks a photo failed when rendering its thumbnail throws, and goes on", async () => {
    const { useSyncRefreshStore } = await import("@/shared/services/processing/stores/sync-refresh.store")
    const { emit } = await import("@/shared/events")
    catalog.projectId = "p"
    useSyncRefreshStore.setState({ status: {} })
    status.completeOperation.mockClear()
    renderThumbnailNow.mockImplementationOnce(async () => {
      throw new Error("render failed")
    })

    emit("images-changed", { ids: ["warm"] })
    await waitUntil(() => expect(status.completeOperation).toHaveBeenCalled())
    expect(useSyncRefreshStore.getState().status).toEqual({ warm: "failed" })
  })
})
