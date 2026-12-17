/** The AI-mask bitmaps loaded for the zoom worker are freed when the photo is gone before they could be handed over. */
import { expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import { act, renderHook } from "@testing-library/react"

const openZoomSession = vi.fn()
await mockModule("@/features/develop/services/zoom-tiles-client.service", () => ({
  openZoomSession,
  requestZoomTiles: vi.fn(),
  closeZoomSession: vi.fn(async () => undefined)
}))
const loadZoomSetup = vi.fn()
await mockModule("@/features/develop/components/viewer/helpers/zoom-tiles.helpers", async original => ({
  ...original,
  loadZoomSetup
}))
await mockModule("@/shared/services/catalog", async original => ({
  ...original,
  getOriginalBlob: async () => new Blob(["raw"])
}))

import { useEditorStore } from "../../../stores"
import { useZoomTiles } from "../../../components/viewer/hooks/useZoomTiles"

it("closes the bitmaps of a zoom session that was left while it opened", async () => {
  let loaded!: (setup: unknown) => void
  loadZoomSetup.mockImplementation(() => new Promise(res => (loaded = res)))
  useEditorStore.setState({ zoom: 4 })
  const input = {
    image: { id: "a", fileName: "a.jpg", dimensions: { width: 4000, height: 3000 } },
    pipeline: { gpuAvailable: true, activeBackend: "webgl2" },
    geometry: { hasOutput: true, displayScale: 4, dispW: 100, dispH: 100, containerW: 50, containerH: 50 },
    suppressed: false
  } as never
  const { unmount } = renderHook(() => useZoomTiles(input))
  await act(() => waitUntil(() => expect(loadZoomSetup).toHaveBeenCalled()))
  unmount()
  const mask = { close: vi.fn() }
  await act(async () => loaded({ setup: {}, transfer: [mask] }))
  expect(openZoomSession).not.toHaveBeenCalled()
  expect(mask.close).toHaveBeenCalledTimes(1)
})
