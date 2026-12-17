/** The rendered looks of presets, profiles and LUTs: the tile hook (cache, order, abort) and the desktop hover preview. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, render, renderHook, screen } from "@testing-library/react"
import { renderSignature, type ImageRecord } from "@/core/entities/image-record"
import type { EditSettings } from "@/core/entities/edit-settings"
import { makeImageRecord } from "@/test/factories"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"

type Call = {
  image: ImageRecord
  settings: EditSettings
  size?: number
  signal?: AbortSignal
  done: (u: string | null) => void
}
const calls: Call[] = []
/** Every render waits for the test to answer it, so the order and the aborts can be observed. */
await mockModule("@/shared/services/catalog", () => ({
  renderSettingsPreview: (
    image: ImageRecord,
    settings: EditSettings,
    _masks: unknown,
    size?: number,
    signal?: AbortSignal
  ) => new Promise<string | null>(resolve => calls.push({ image, settings, size, signal, done: resolve }))
}))

const { usePresetPreviews } = await import("../../../components/presets/hooks")
const { tileCache } = await import("../../../components/presets/services")
const { HoverPreview } = await import("../../../components/presets/components/HoverPreview")
const { REFRESH_DEBOUNCE_MS, TILE_CACHE_MAX, TILE_PX } = await import("../../../components/presets/constants")

const looks = [
  { id: "p1", name: "One", settings: { exposure: 1 } },
  { id: "p2", name: "Two", settings: { exposure: 2 } },
  { id: "p3", name: "Three", settings: { exposure: 3 } }
]
const one = [looks[0]]
const image = makeImageRecord("a")
const keyOf = (ns: string, img: ImageRecord, id: string) => `${ns}:${img.id}:${id}:${renderSignature(img)}`
/** Lets the tile loop reach its next await. */
const tick = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 5)))
/** Answers the oldest pending render. */
const answer = async (url: string | null) => {
  await waitUntil(() => expect(calls.length).toBeGreaterThan(0))
  await act(async () => calls.shift()!.done(url))
  await tick()
}

beforeEach(() => {
  calls.length = 0
  tileCache.clear()
})
afterEach(cleanup)

describe("usePresetPreviews", () => {
  it("renders the looks one at a time in order, on the photo with each look laid over its edit", async () => {
    const { result } = renderHook(() => usePresetPreviews(image, looks))
    await waitUntil(() => expect(calls).toHaveLength(1))
    expect(calls[0].settings.exposure).toBe(1)
    expect(calls[0].size).toBe(TILE_PX)
    await tick()
    expect(calls).toHaveLength(1) // the second waits for the first
    await answer("blob:1")
    expect(result.current).toEqual({ p1: "blob:1" })
    await waitUntil(() => expect(calls).toHaveLength(1))
    expect(calls[0].settings.exposure).toBe(2)
    await answer("blob:2")
    await answer(null) // a render that gives nothing leaves its tile empty
    expect(result.current).toEqual({ p1: "blob:1", p2: "blob:2" })
    expect(tileCache.get(keyOf("preset", image, "p1"))).toBe("blob:1")
    expect(tileCache.has(keyOf("preset", image, "p3"))).toBe(false)
  })

  it("shows cached tiles at once and does not render them again", async () => {
    tileCache.set(keyOf("preset", image, "p1"), "blob:cached")
    tileCache.set(keyOf("preset", image, "p2"), "blob:cached2")
    const { result } = renderHook(() => usePresetPreviews(image, looks))
    expect(result.current).toEqual({ p1: "blob:cached", p2: "blob:cached2" })
    await waitUntil(() => expect(calls).toHaveLength(1))
    expect(calls[0].settings.exposure).toBe(3) // only the third needed a render
  })

  it("keeps tiles of other kinds apart by namespace", async () => {
    tileCache.set(keyOf("preset", image, "p1"), "blob:preset")
    const { result } = renderHook(() => usePresetPreviews(image, looks, "lut"))
    expect(result.current).toEqual({})
    await waitUntil(() => expect(calls).toHaveLength(1))
    await answer("blob:lut")
    expect(tileCache.get(keyOf("lut", image, "p1"))).toBe("blob:lut")
    expect(result.current.p1).toBe("blob:lut")
  })

  it("forgets the oldest tile once the cache is full", async () => {
    for (let i = 0; i < TILE_CACHE_MAX; i++) tileCache.set(`old:${i}`, `blob:${i}`)
    renderHook(() => usePresetPreviews(image, one))
    await waitUntil(() => expect(calls).toHaveLength(1))
    await answer("blob:new")
    expect(tileCache.size).toBe(TILE_CACHE_MAX)
    expect(tileCache.has("old:0")).toBe(false)
    expect(tileCache.has("old:1")).toBe(true)
    expect(tileCache.get(keyOf("preset", image, "p1"))).toBe("blob:new")
  })

  it("abandons the walk when unmounted: the render is aborted and a late answer is dropped", async () => {
    const { unmount } = renderHook(() => usePresetPreviews(image, looks))
    await waitUntil(() => expect(calls).toHaveLength(1))
    const pending = calls[0]
    unmount()
    expect(pending.signal?.aborted).toBe(true)
    await act(async () => pending.done("blob:late"))
    await tick()
    expect(tileCache.size).toBe(0)
    expect(calls).toHaveLength(1) // the loop did not go on to the next look
  })

  it("waits for edits to settle before it renders again for a changed photo", async () => {
    const { rerender } = renderHook(({ img }) => usePresetPreviews(img, one), { initialProps: { img: image } })
    await waitUntil(() => expect(calls).toHaveLength(1))
    await answer("blob:1")
    const edited = makeImageRecord("a", {
      processed: true,
      editSettings: { ...image.editSettings, exposure: 0.4 }
    })
    const start = Date.now()
    rerender({ img: edited })
    await waitUntil(() => expect(calls).toHaveLength(1), { timeout: REFRESH_DEBOUNCE_MS * 3 })
    expect(Date.now() - start).toBeGreaterThanOrEqual(REFRESH_DEBOUNCE_MS - 50)
    expect(calls[0].image).toBe(edited)
  })

  it("an edit while a tile renders aborts that render", async () => {
    const { rerender } = renderHook(({ img }) => usePresetPreviews(img, looks), { initialProps: { img: image } })
    await waitUntil(() => expect(calls).toHaveLength(1))
    const first = calls[0]
    rerender({ img: makeImageRecord("a", { processed: true }) })
    expect(first.signal?.aborted).toBe(true)
  })
})

describe("HoverPreview", () => {
  const hovered = { id: "h1", name: "Faded", settings: { exposure: -1 } }

  it("says the idle text while nothing is hovered", () => {
    render(<HoverPreview image={image} hovered={null} idleText="Hover a preset" />)
    expect(screen.getByText("Hover a preset")).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it("renders the photo with the hovered look, names it, and shows the result", async () => {
    const { container } = render(<HoverPreview image={image} hovered={hovered} idleText="Hover a preset" />)
    expect(screen.getByText("Rendering preview…")).toBeTruthy()
    expect(screen.getByText("Faded")).toBeTruthy()
    await waitUntil(() => expect(calls).toHaveLength(1))
    expect(calls[0].settings.exposure).toBe(-1)
    expect(calls[0].size).toBeUndefined()
    await answer("blob:hover")
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:hover")
  })

  it("leaving the look clears the picture, and hovering it again reuses the finished render", async () => {
    const { container, rerender } = render(<HoverPreview image={image} hovered={hovered} idleText="Idle" />)
    await answer("blob:hover")
    rerender(<HoverPreview image={image} hovered={null} idleText="Idle" />)
    expect(container.querySelector("img") === null).toBe(true)
    expect(screen.getByText("Idle")).toBeTruthy()
    rerender(<HoverPreview image={image} hovered={hovered} idleText="Idle" />)
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:hover")
    expect(calls).toHaveLength(0)
  })

  it("moving on aborts the render still waiting and ignores its late answer", async () => {
    const { container, rerender } = render(<HoverPreview image={image} hovered={hovered} idleText="Idle" />)
    await waitUntil(() => expect(calls).toHaveLength(1))
    const first = calls[0]
    rerender(<HoverPreview image={image} hovered={{ ...hovered, id: "h2", name: "Other" }} idleText="Idle" />)
    expect(first.signal?.aborted).toBe(true)
    await act(async () => first.done("blob:stale"))
    expect(container.querySelector("img") === null).toBe(true)
    await waitUntil(() => expect(calls).toHaveLength(2))
    calls.shift() // the aborted render is answered already
    await answer("blob:fresh")
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:fresh")
  })

  it("keeps the message when the render gives nothing", async () => {
    const { container } = render(<HoverPreview image={image} hovered={hovered} idleText="Idle" />)
    await answer(null)
    expect(container.querySelector("img") === null).toBe(true)
    expect(screen.getByText("Rendering preview…")).toBeTruthy()
  })
})
