/** The viewer owns a cold RAW's camera preview: it is freed once nothing shows it, also when the open is abandoned. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { act, renderHook } from "@testing-library/react"

const openEditSource = vi.fn()
await mockModule("@/shared/services/catalog", async original => ({
  ...original,
  openEditSource,
  shouldMatch: () => false
}))

import { useRenderPipeline } from "../../../hooks"

const photo = (id: string) => ({ id, isRaw: true }) as never
const bitmap = () => ({ width: 4, height: 2, close: vi.fn() })

describe("useRenderPipeline — the camera preview of a cold RAW", () => {
  let preview: ReturnType<typeof bitmap>
  let finish: (source: unknown) => Promise<void>
  beforeEach(() => {
    preview = bitmap()
    const complete = new Promise(resolve => {
      finish = async source => act(async () => resolve(source))
    })
    openEditSource.mockReset().mockResolvedValue(null)
    openEditSource.mockResolvedValueOnce({
      linear: null,
      bitmap: preview,
      preview: true,
      interim: Promise.resolve(null),
      complete
    })
  })
  const open = async () => {
    const hook = renderHook(({ id }) => useRenderPipeline(photo(id)), { initialProps: { id: "a" } })
    await act(async () => undefined)
    expect(preview.close).not.toHaveBeenCalled() // on screen
    return hook
  }

  it("is closed once the final source replaced it; the final one is the cache's own", async () => {
    await open()
    const final = bitmap()
    await finish({ bitmap: final })
    expect(preview.close).toHaveBeenCalledTimes(1)
    expect(final.close).not.toHaveBeenCalled()
  })

  it("is closed when another photo is opened before the decode ended", async () => {
    const { rerender } = await open()
    await act(async () => rerender({ id: "b" }))
    expect(preview.close).toHaveBeenCalledTimes(1)
    await finish({ bitmap: bitmap() })
    expect(preview.close).toHaveBeenCalledTimes(1)
  })

  it("is closed when Develop is left", async () => {
    const { unmount } = await open()
    unmount()
    expect(preview.close).toHaveBeenCalledTimes(1)
  })
})
