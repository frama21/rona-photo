/** A tile asks for a new thumbnail while it is on screen and its picture is behind the photo, and lets go when it leaves. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { renderHook } from "@testing-library/react"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "@/test/store-test-utils"
import type { ImageRecord } from "@/core/entities/image-record"

const requestThumbnail = vi.fn<(image: ImageRecord) => void>()
const releaseThumbnail = vi.fn<(id: string) => void>()
const isThumbnailCurrent = vi.fn<(image: ImageRecord, onDisk?: string) => boolean>()
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { assetUrl: async () => null, watchAsset: () => () => undefined }
}))
await mockModule("@/shared/services/processing", () => ({
  requestThumbnail,
  releaseThumbnail,
  isThumbnailCurrent
}))

import { useAppStore } from "@/app/stores"
import { useThumbnail } from "@/shared/services/catalog"

beforeEach(() => {
  requestThumbnail.mockReset()
  releaseThumbnail.mockReset()
  isThumbnailCurrent.mockReset().mockReturnValue(false)
  resetStore(["a"])
})

describe("useThumbnail — regeneration", () => {
  it("asks for the photo's thumbnail while its picture is behind, and releases it on unmount", () => {
    const image = useAppStore.getState().catalog.images[0]!
    const { unmount } = renderHook(() => useThumbnail(image, "md"))
    expect(requestThumbnail).toHaveBeenCalledWith(image)
    expect(releaseThumbnail).not.toHaveBeenCalled()
    unmount()
    expect(releaseThumbnail).toHaveBeenCalledWith("a")
  })

  it("asks for nothing when the picture is current", () => {
    isThumbnailCurrent.mockReturnValue(true)
    const { unmount } = renderHook(() => useThumbnail(makeImageRecord("a"), "md"))
    unmount()
    expect(requestThumbnail).not.toHaveBeenCalled()
    expect(releaseThumbnail).not.toHaveBeenCalled()
  })

  it("lets go of the old photo before asking for the next when the cell is recycled", () => {
    const { rerender } = renderHook(({ image }) => useThumbnail(image, "md"), {
      initialProps: { image: makeImageRecord("a") }
    })
    rerender({ image: makeImageRecord("b") })
    expect(releaseThumbnail).toHaveBeenCalledWith("a")
    expect(requestThumbnail.mock.calls.map(([i]) => i.id)).toEqual(["a", "b"])
  })
})
