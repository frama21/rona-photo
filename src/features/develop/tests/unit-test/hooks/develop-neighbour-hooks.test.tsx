/** The filmstrip's list keeps its identity while sliders move, and the photos next to the open one are prefetched. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, renderHook } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { advanceTimers } from "@/test/wait"
import { resetStore } from "@/test/store-test-utils"
import type { ImageRecord } from "@/core/entities/image-record"

const prefetchEditSource = vi.fn<(image: ImageRecord, signal?: AbortSignal) => Promise<void>>()
await mockModule("@/shared/services/catalog", async original => ({ ...original, prefetchEditSource }))

import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../../../stores"
import { useVisibleImages, usePrefetchNeighbours } from "../../../hooks"
import { PREFETCH_DELAY_MS } from "../../../constants"

const ids = () => prefetchEditSource.mock.calls.map(([image]) => image.id)

beforeEach(() => {
  resetStore(["a", "b", "c"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  prefetchEditSource.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("useVisibleImages", () => {
  it("lists the photos the filmstrip shows", () => {
    const { result } = renderHook(() => useVisibleImages())
    expect(result.current.map(i => i.id)).toEqual(["a", "b", "c"])
  })

  it("keeps the same list while only the edit fields of a photo change (a slider drag)", () => {
    const { result } = renderHook(() => useVisibleImages())
    const before = result.current
    act(() =>
      useAppStore.getState().catalog.updateImage("b", { processed: true, editedAt: "2026-02-01T00:00:00.000Z" })
    )
    expect(result.current).toBe(before)
  })

  it("gives a new list when a displayed field changes", () => {
    const { result } = renderHook(() => useVisibleImages())
    const before = result.current
    act(() => useAppStore.getState().catalog.setRating(["b"], 4))
    expect(result.current).not.toBe(before)
    expect(result.current.find(i => i.id === "b")?.rating).toBe(4)
  })

  it("gives a new list when photos are added", () => {
    const { result } = renderHook(() => useVisibleImages())
    const before = result.current
    act(() => void resetStore(["a", "b", "c", "d"]))
    expect(result.current).not.toBe(before)
    expect(result.current).toHaveLength(4)
  })
})

describe("usePrefetchNeighbours", () => {
  it("prefetches the next photo, then the previous one, once the open photo settled", async () => {
    vi.useFakeTimers()
    useEditorStore.setState({ editingImageId: "b" })
    renderHook(() => usePrefetchNeighbours())
    await advanceTimers(PREFETCH_DELAY_MS - 1)
    expect(ids()).toEqual([])
    await advanceTimers(2)
    expect(ids()).toEqual(["c", "a"])
    expect(prefetchEditSource.mock.calls[0]![1]!.aborted).toBe(false)
  })

  it("prefetches only the neighbour that exists at the ends of the list", async () => {
    vi.useFakeTimers()
    useEditorStore.setState({ editingImageId: "c" })
    renderHook(() => usePrefetchNeighbours())
    await advanceTimers(PREFETCH_DELAY_MS + 1)
    expect(ids()).toEqual(["b"])
  })

  it("does nothing when no photo is open or the open one is not in the list", async () => {
    vi.useFakeTimers()
    renderHook(() => usePrefetchNeighbours())
    await advanceTimers(PREFETCH_DELAY_MS + 1)
    expect(vi.getTimerCount()).toBe(0)
    act(() => useEditorStore.setState({ editingImageId: "ghost" }))
    await advanceTimers(PREFETCH_DELAY_MS + 1)
    expect(prefetchEditSource).not.toHaveBeenCalled()
  })

  it("drops the prefetch when the user moves on before it starts, and aborts one in flight", async () => {
    vi.useFakeTimers()
    useEditorStore.setState({ editingImageId: "a" })
    const hook = renderHook(() => usePrefetchNeighbours())
    hook.unmount()
    await advanceTimers(PREFETCH_DELAY_MS + 1)
    expect(prefetchEditSource).not.toHaveBeenCalled()

    let finish!: () => void
    prefetchEditSource.mockReturnValueOnce(new Promise<void>(resolve => (finish = resolve)))
    const again = renderHook(() => usePrefetchNeighbours())
    await advanceTimers(PREFETCH_DELAY_MS + 1)
    expect(ids()).toEqual(["b"])
    const signal = prefetchEditSource.mock.calls[0]![1]!
    again.unmount()
    expect(signal.aborted).toBe(true)
    finish()
    await advanceTimers(1)
    expect(ids()).toEqual(["b"]) // the previous neighbour is not fetched after moving on
  })
})
