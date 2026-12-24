/** Zoom tiles: the worker session, the requests while zoomed in, the overlay drawing, and what drops the tiles. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, render, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../../test/store-test-utils"
import type { ZoomOpened, ZoomTileRequest } from "@/core/export"
import { markRawDecodeFailed } from "@/core/codecs/decode/services"

type TileCallback = (rect: { x: number; y: number; width: number; height: number }, bitmap: ImageBitmap) => void
const cancel = vi.fn()
const openZoomSession = vi.fn<(job: Record<string, unknown>, transfer: unknown[]) => Promise<ZoomOpened>>()
const requestZoomTiles = vi.fn<(request: ZoomTileRequest, transfer: unknown[], onTile: TileCallback) => unknown>()
const closeZoomSession = vi.fn(async () => undefined)
await mockModule("@/features/develop/services/zoom-tiles-client.service", () => ({
  openZoomSession,
  requestZoomTiles,
  closeZoomSession
}))
const getOriginalBlob = vi.fn<(image: unknown) => Promise<Blob | null>>()
const loadMaskBitmap = vi.fn<(ref: string) => Promise<ImageBitmap | null>>()
const lut = { size: 3 }
const getLutForSettings = vi.fn(async (_settings: unknown) => lut as never)
await mockModule("@/shared/services/catalog", async original => ({
  ...original,
  getOriginalBlob,
  loadMaskBitmap,
  getLutForSettings
}))

import { useEditorStore } from "../../../stores"
import { useZoomTiles } from "../../../components/viewer/hooks/useZoomTiles"
import { ZoomTilesOverlay } from "../../../components/viewer/components/ZoomTilesOverlay"
import type { UseZoomTilesInput, ZoomTilesView } from "../../../components/viewer/types"

const ed = () => useEditorStore.getState()
const bitmap = () => ({ close: vi.fn() }) as unknown as ImageBitmap & { close: ReturnType<typeof vi.fn> }

const imageA = { id: "a", fileName: "a.jpg", dimensions: { width: 4000, height: 3000 }, isRaw: false }
const imageB = { id: "b", fileName: "b.cr3", dimensions: { width: 4000, height: 3000 }, isRaw: true }
const geometry = {
  hasOutput: true,
  displayScale: 2,
  dispW: 2000,
  dispH: 1500,
  containerW: 1000,
  containerH: 800
}
const gpu = { gpuAvailable: true, activeBackend: "webgl2" }
const input = (over: Partial<UseZoomTilesInput> = {}) =>
  ({ image: imageA, pipeline: gpu, geometry, suppressed: false, ...over }) as unknown as UseZoomTilesInput

let view: ZoomTilesView
function Harness(props: { input: UseZoomTilesInput }) {
  view = useZoomTiles(props.input)
  return <ZoomTilesOverlay {...view} />
}
const mount = (i = input()) => render(<Harness input={i} />)

/** The tile requests asked for so far, and the callback of the latest one. */
const lastRequest = () => requestZoomTiles.mock.calls.at(-1)!
const settle = () => act(async () => void (await new Promise(r => setTimeout(r, 0))))
/** Waits for the Nth tile request (outside `act`: the open chain needs React to render between its steps). */
const requested = (count = 1) => waitFor(() => expect(requestZoomTiles).toHaveBeenCalledTimes(count))
/** Lets the debounce and pending promises run, for the cases where nothing is expected to happen. */
const idle = (ms: number) => act(async () => void (await new Promise(r => setTimeout(r, ms))))

const draws: unknown[][] = []
const ctx = { clearRect: vi.fn(), drawImage: vi.fn((...args: unknown[]) => void draws.push(args)) }
let getContext: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.clearAllMocks()
  draws.length = 0
  openZoomSession.mockResolvedValue({ ok: true, width: 4000, height: 3000, backend: "webgl2" })
  requestZoomTiles.mockImplementation(() => ({ cancel, done: Promise.resolve() }))
  getOriginalBlob.mockResolvedValue(new Blob(["raw"]))
  loadMaskBitmap.mockResolvedValue(null)
  getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never)
  resetStore(["a", "b"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  ed().setZoom(2)
})
afterEach(() => {
  cleanup()
  getContext.mockRestore()
})

describe("session", () => {
  it("opens at the first zoom past the preview with the photo's original, then asks for the visible tiles", async () => {
    mount()
    await requested()
    expect(openZoomSession).toHaveBeenCalledTimes(1)
    const [job, transfer] = openZoomSession.mock.calls[0]
    expect(job).toMatchObject({
      imageId: "a",
      sourceName: "a.jpg",
      sourceFormat: "image",
      sourceWidth: 4000,
      sourceHeight: 3000
    })
    expect(transfer).toEqual([])
    const [request, ,] = lastRequest()
    expect(request.outputWidth).toBe(2000)
    expect(request.tiles.length).toBeGreaterThan(0)
    expect(request.tiles.length).toBeLessThanOrEqual(64)
    expect(request.setup).toBeUndefined() // the worker already has this setup
    expect(request.grainSeed).toEqual(expect.any(Number))
  })

  it("hands a RAW original over as RAW", async () => {
    mount(input({ image: imageB } as never))
    await requested()
    expect(openZoomSession.mock.calls[0][0].sourceFormat).toBe("raw")
  })

  it("decodes the photo the way the normal view did: a TIFF as imported, no second try of a failed RAW", async () => {
    const { rerender } = mount(input({ image: { ...imageA, tiffManaged: true } } as never))
    await requested()
    expect(openZoomSession.mock.calls[0][0]).toMatchObject({ asStored: false, skipRawDecode: false })
    markRawDecodeFailed("zoom-failed")
    rerender(<Harness input={input({ image: { ...imageB, id: "zoom-failed" } } as never)} />)
    await waitFor(() => expect(openZoomSession).toHaveBeenCalledTimes(2))
    expect(openZoomSession.mock.calls[1][0]).toMatchObject({ asStored: true, skipRawDecode: true })
  })

  it("stays closed while not zoomed in, and while the display is not past the preview", async () => {
    ed().setZoom(0)
    const { rerender } = mount()
    await settle()
    rerender(<Harness input={input({ geometry: { ...geometry, displayScale: 0.8 } } as never)} />)
    await settle()
    expect(openZoomSession).not.toHaveBeenCalled()
    expect(view.previewDetail).toBe(false)
  })

  it("opens once per photo, not again on a re-render", async () => {
    const { rerender } = mount()
    await requested()
    rerender(<Harness input={input()} />)
    await settle()
    expect(openZoomSession).toHaveBeenCalledTimes(1)
  })

  it("says the detail is only a preview when the device may not decode the full photo", async () => {
    mount(input({ pipeline: { gpuAvailable: false, activeBackend: null } } as never))
    await settle()
    expect(view.previewDetail).toBe(true)
    expect(openZoomSession).not.toHaveBeenCalled()
  })

  it("says so too when the worker could not open the photo, and asks for no tiles", async () => {
    openZoomSession.mockResolvedValue({ ok: false, reason: "decode" })
    mount()
    await waitFor(() => expect(view.previewDetail).toBe(true))
    await idle(250)
    expect(requestZoomTiles).not.toHaveBeenCalled()
  })

  it("fails the same way when the original cannot be read", async () => {
    getOriginalBlob.mockResolvedValue(null)
    mount()
    await waitFor(() => expect(view.previewDetail).toBe(true))
    expect(openZoomSession).not.toHaveBeenCalled()
  })

  it("fails the same way when reading the original throws", async () => {
    getOriginalBlob.mockRejectedValue(new Error("gone"))
    mount()
    await waitFor(() => expect(view.previewDetail).toBe(true))
  })

  it("forgets a session that finishes opening after the photo was left", async () => {
    let open!: (v: ZoomOpened) => void
    openZoomSession.mockImplementation(() => new Promise(res => (open = res)))
    const { unmount } = mount()
    await waitFor(() => expect(openZoomSession).toHaveBeenCalled())
    unmount()
    await act(async () => open({ ok: true, width: 4000, height: 3000, backend: "webgl2" }))
    await idle(250)
    expect(requestZoomTiles).not.toHaveBeenCalled()
  })

  it("does not open for an original that was read after the photo was left", async () => {
    let read!: (b: Blob) => void
    getOriginalBlob.mockImplementation(() => new Promise(res => (read = res)))
    const { unmount } = mount()
    await waitFor(() => expect(getOriginalBlob).toHaveBeenCalled())
    unmount()
    await act(async () => read(new Blob(["x"])))
    expect(openZoomSession).not.toHaveBeenCalled()
  })

  it("ends the session when another photo opens, and opens a new one for it", async () => {
    const { rerender } = mount()
    await requested()
    rerender(<Harness input={input({ image: imageB } as never)} />)
    await waitFor(() => expect(openZoomSession).toHaveBeenCalledTimes(2))
    expect(closeZoomSession).toHaveBeenCalledTimes(1)
    expect(openZoomSession.mock.calls[1][0].imageId).toBe("b")
  })

  it("ends the session and cancels the request in flight when Develop is left", async () => {
    const { unmount } = mount()
    await requested()
    unmount()
    expect(closeZoomSession).toHaveBeenCalledTimes(1)
    expect(cancel).toHaveBeenCalled()
  })
})

describe("overlay box", () => {
  it("covers the part of the frame the container shows", async () => {
    mount()
    expect(view.box).toEqual({ left: 500, top: 350, width: 1000, height: 800 })
    await requested()
  })

  it("follows the pan and never leaves the frame", async () => {
    ed().setPan({ x: 800, y: -100 })
    mount()
    expect(view.box).toEqual({ left: 0, top: 450, width: 700, height: 800 })
    await requested()
  })
})

describe("tiles", () => {
  it("draws an arriving tile over the frame and fades the overlay in", async () => {
    const { container } = mount()
    await requested()
    expect(view.shown).toBe(false)
    expect(container.querySelector("canvas")!.style.opacity).toBe("0")
    const [request, , onTile] = lastRequest()
    const first = request.tiles[0]
    act(() => onTile(first, bitmap()))
    expect(view.shown).toBe(true)
    const canvas = container.querySelector("canvas")!
    expect(canvas.style.opacity).toBe("1")
    expect(canvas.width).toBe(1000)
    expect(canvas.height).toBe(800)
    const drawn = draws.at(-1)!
    // One output pixel per CSS pixel at this zoom: the tile sits at its own offset minus the box's.
    expect(drawn.slice(1)).toEqual([first.x - 500, first.y - 350, first.width, first.height])
  })

  it("asks only for tiles it does not hold: a second request after a pan leaves out the delivered ones", async () => {
    mount()
    await requested()
    const [first, , onTile] = lastRequest()
    const delivered = first.tiles.slice(0, 3)
    act(() => delivered.forEach(t => onTile(t, bitmap())))
    act(() => ed().setPan({ x: 40, y: 0 }))
    await requested(2)
    const second = lastRequest()[0]
    expect(cancel).toHaveBeenCalled() // the earlier request stops
    const keys = (r: ZoomTileRequest) => r.tiles.map(t => `${t.x},${t.y}`)
    for (const t of delivered) expect(keys(second)).not.toContain(`${t.x},${t.y}`)
  })

  it("asks for nothing more once every tile in view is held", async () => {
    mount()
    await requested()
    const [first, , onTile] = lastRequest()
    act(() => first.tiles.forEach(t => onTile(t, bitmap())))
    act(() => ed().setPan({ x: 1, y: 0 }))
    await idle(300)
    expect(requestZoomTiles).toHaveBeenCalledTimes(1)
  })

  it("drops the tiles at once when the photo is edited and asks again after the edit settles", async () => {
    mount()
    await requested()
    const [first, , onTile] = lastRequest()
    act(() => onTile(first.tiles[0], bitmap()))
    expect(view.shown).toBe(true)
    act(() => ed().setAdjustment("exposure", 1))
    expect(view.shown).toBe(false)
    expect(cancel).toHaveBeenCalled()
    await requested(2)
  })

  it("closes a tile that arrives after the photo was edited", async () => {
    mount()
    await requested()
    const [first, , onTile] = lastRequest()
    act(() => ed().setAdjustment("exposure", 1))
    const late = bitmap()
    act(() => onTile(first.tiles[0], late))
    expect(late.close).toHaveBeenCalledTimes(1)
    expect(view.shown).toBe(false)
  })

  it("keeps the overlay hidden while the normal canvas shows something else, and asks for nothing", async () => {
    const { rerender } = mount()
    await requested()
    const [first, , onTile] = lastRequest()
    act(() => onTile(first.tiles[0], bitmap()))
    expect(view.shown).toBe(true)
    rerender(<Harness input={input({ suppressed: true })} />)
    expect(view.shown).toBe(false)
    act(() => ed().setPan({ x: 300, y: 0 }))
    await idle(300)
    expect(requestZoomTiles).toHaveBeenCalledTimes(1)
  })

  it("sends the LUT again when it changed since the session opened", async () => {
    mount()
    await requested()
    act(() => {
      ed().setAdjustment("lut.enabled", true)
      ed().setAdjustment("lut.fileName", "warm.cube")
    })
    await requested(2)
    expect<unknown>(lastRequest()[0].setup).toEqual({ lut, aiMaskBitmaps: [] })
  })

  it("closes the mask bitmaps of a setup that was loaded for an edit that is already outdated", async () => {
    mount()
    await requested()
    const stale = bitmap()
    let release!: (b: ImageBitmap) => void
    loadMaskBitmap.mockImplementationOnce(() => new Promise(res => (release = res)))
    act(() => {
      useEditorStore.setState(s => {
        s.masks = [{ id: "m", kind: "ai-subject", bitmapRef: "m.png" } as never]
        s.renderVersion++
      })
    })
    await waitFor(() => expect(loadMaskBitmap).toHaveBeenCalledTimes(1))
    act(() => ed().setAdjustment("exposure", 2)) // the edit moves on while the bitmap loads
    await act(async () => release(stale))
    expect(stale.close).toHaveBeenCalledTimes(1)
    expect(requestZoomTiles).toHaveBeenCalledTimes(1)
  })
})
