/** A Library tile keeps its picture while its generation is swapped, and never shows another photo's (ADR-0027). */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { renderHook, act, waitFor } from "@testing-library/react"

const resolvers = new Map<string, (url: string | null) => void>()
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    assetUrl: (_p: string, _k: string, name: string) => new Promise(res => resolvers.set(name, res))
  }
}))
await mockModule("@/shared/services/processing", () => ({
  requestThumbnail: vi.fn(),
  releaseThumbnail: vi.fn(),
  isThumbnailCurrent: () => true
}))

import { useAppStore } from "@/app/stores"
import { useThumbnail } from "@/shared/services/catalog"

const image = (id: string) => ({ id, isRaw: false, processed: false, editSettings: {}, masks: [] }) as never

beforeEach(() => {
  resolvers.clear()
  useAppStore.setState(useAppStore.getInitialState(), true)
  useAppStore.getState().catalog.setProject({
    id: "p",
    name: "P",
    mode: "opfs",
    settings: { mode: "opfs", previewResolution: 1920, writeSidecars: false },
    createdAt: "",
    images: [],
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: []
  } as never)
})

describe("useThumbnail", () => {
  it("keeps showing the current picture while a newer generation is being resolved", async () => {
    const { result } = renderHook(() => useThumbnail(image("a"), "md"))
    await waitFor(() => expect(resolvers.has("a.jpg")).toBe(true))
    await act(async () => resolvers.get("a.jpg")!("blob:old"))
    expect(result.current).toBe("blob:old")

    act(() => useAppStore.getState().catalog.setThumbSig("a", "s2")) // the regenerator landed a new generation
    await waitFor(() => expect(resolvers.has("a.s2.jpg")).toBe(true))
    expect(result.current).toBe("blob:old") // not blank while the new file is being read
    await act(async () => resolvers.get("a.s2.jpg")!("blob:new"))
    expect(result.current).toBe("blob:new")
  })

  it("a photo whose newer file is missing keeps the picture it has instead of going blank", async () => {
    const { result } = renderHook(() => useThumbnail(image("a"), "md"))
    await waitFor(() => expect(resolvers.has("a.jpg")).toBe(true))
    await act(async () => resolvers.get("a.jpg")!("blob:old"))
    act(() => useAppStore.getState().catalog.setThumbSig("a", "gone"))
    await waitFor(() => expect(resolvers.has("a.gone.jpg")).toBe(true))
    await act(async () => resolvers.get("a.gone.jpg")!(null))
    expect(result.current).toBe("blob:old")
  })

  it("never shows one photo's picture on another (a recycled grid cell)", async () => {
    const { result, rerender } = renderHook(({ id }) => useThumbnail(image(id), "md"), {
      initialProps: { id: "a" }
    })
    await waitFor(() => expect(resolvers.has("a.jpg")).toBe(true))
    await act(async () => resolvers.get("a.jpg")!("blob:a"))
    expect(result.current).toBe("blob:a")
    rerender({ id: "b" })
    await waitFor(() => expect(result.current).toBeNull())
    await waitFor(() => expect(resolvers.has("b.jpg")).toBe(true))
    await act(async () => resolvers.get("b.jpg")!("blob:b"))
    expect(result.current).toBe("blob:b")
  })
})
