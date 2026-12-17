/** Every changed record whose render signature is ahead of its thumbnail is enqueued after a quiet period (ADR-0048). */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"

type Listener = (s: unknown, p: unknown) => void
const store = (() => {
  const listeners: Listener[] = []
  const state = { catalog: { images: [] as { id: string; v: number }[] } }
  return {
    state,
    set(images: { id: string; v: number }[]) {
      const prev = { catalog: { ...state.catalog } }
      state.catalog = { images }
      listeners.forEach(l => l(state, prev))
    },
    subscribe: (l: Listener) => {
      listeners.push(l)
      return () => listeners.splice(listeners.indexOf(l), 1)
    }
  }
})()
await mockModule("@/app/stores", () => ({
  useAppStore: { getState: () => store.state, subscribe: store.subscribe }
}))
const requestThumbnail = vi.fn()
await mockModule("@/shared/services/processing/services/thumbnail.service", () => ({ requestThumbnail }))

const a1 = { id: "a", v: 1 }
const b1 = { id: "b", v: 1 }

beforeEach(() => {
  vi.useFakeTimers()
  requestThumbnail.mockClear()
  store.state.catalog.images = [a1, b1]
})
afterEach(() => vi.useRealTimers())

describe("thumbnail freshness", () => {
  it("enqueues only the records that changed, pinned, once the changes settle", async () => {
    const { startThumbnailFreshness } =
      await import("@/shared/services/processing/services/thumbnail-freshness.service")
    startThumbnailFreshness()
    startThumbnailFreshness() // idempotent
    const a2 = { id: "a", v: 2 }
    store.set([a2, b1])
    vi.advanceTimersByTime(400)
    store.set([{ id: "a", v: 3 }, b1]) // a live drag keeps re-arming the debounce
    vi.advanceTimersByTime(400)
    expect(requestThumbnail).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)
    expect(requestThumbnail).toHaveBeenCalledTimes(1)
    expect(requestThumbnail).toHaveBeenCalledWith({ id: "a", v: 3 }, true)
  })

  it("forgets pending work on a project switch", async () => {
    const { resetThumbnailFreshness } =
      await import("@/shared/services/processing/services/thumbnail-freshness.service")
    store.set([{ id: "a", v: 9 }, b1])
    resetThumbnailFreshness()
    vi.advanceTimersByTime(2000)
    expect(requestThumbnail).not.toHaveBeenCalled()
  })

  it("requestStaleThumbnails enqueues every renderable photo", async () => {
    const { requestStaleThumbnails } =
      await import("@/shared/services/processing/services/thumbnail-freshness.service")
    store.state.catalog.images = [a1, { id: "m", v: 1, missing: true } as never]
    requestStaleThumbnails()
    expect(requestThumbnail.mock.calls.map(c => (c[0] as { id: string }).id)).toEqual(["a"])
  })
})
