import { describe, expect, it, vi } from "bun:test"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { canZoomFullRes } from "../../../helpers/zoom-gate.helpers"
import { computeHaloPx } from "../../../helpers/halo.helpers"
import { onlyAddsSpots, planZoomTiles, zoomHaloPx, zoomTileKey } from "../../../helpers/zoom-plan.helpers"
import { ZoomTileCache } from "../../../services/zoom-tile-cache.service"
import { ZOOM_TILE_PX } from "../../../constants/zoom-tiles.constants"
import type { ZoomGateInput, ZoomViewport } from "../../../types/zoom-tiles.types"

const desktop: ZoomGateInput = { touch: false, width: 6000, height: 4000, deviceMemoryGB: undefined, gpu: true }

describe("canZoomFullRes (ADR-0051 gate)", () => {
  it("is always on for a desktop with a GPU renderer, whatever the size or the memory figure", () => {
    expect(canZoomFullRes(desktop)).toBe(true)
    expect(canZoomFullRes({ ...desktop, width: 11648, height: 8742, deviceMemoryGB: 2 })).toBe(true)
  })

  it("is off without a GPU renderer (CPU fallback)", () => {
    expect(canZoomFullRes({ ...desktop, gpu: false })).toBe(false)
  })

  it("lets a phone in only for at most 24 MP and at least 6 GB", () => {
    const phone: ZoomGateInput = { ...desktop, touch: true, deviceMemoryGB: 8 }
    expect(canZoomFullRes(phone)).toBe(true)
    expect(canZoomFullRes({ ...phone, width: 6000, height: 4000 })).toBe(true) // exactly 24 MP
    expect(canZoomFullRes({ ...phone, width: 6016, height: 4016 })).toBe(true) // 24.2 MP counts as 24
    expect(canZoomFullRes({ ...phone, width: 6720, height: 4480 })).toBe(false) // 30 MP
    expect(canZoomFullRes({ ...phone, deviceMemoryGB: 6 })).toBe(true)
    expect(canZoomFullRes({ ...phone, deviceMemoryGB: 4 })).toBe(false)
  })

  it("treats a hidden memory figure on a touch device as not enough", () => {
    expect(canZoomFullRes({ ...desktop, touch: true, deviceMemoryGB: undefined })).toBe(false)
  })
})

describe("planZoomTiles", () => {
  // A 1280 x 800 stage showing a frame displayed at 3000 x 2000 CSS px (full frame 6000 x 4000).
  const view: ZoomViewport = { dispW: 3000, dispH: 2000, containerW: 1280, containerH: 800, panX: 0, panY: 0 }

  it("renders at the display's resolution, never above the photo's", () => {
    const plan = planZoomTiles(view, 6000, 4000, 1)!
    expect(plan.outputWidth).toBe(3000)
    expect(plan.outputHeight).toBe(2000)
    expect(plan.tilePerCss).toBe(1)
    expect(planZoomTiles(view, 6000, 4000, 2)!.outputWidth).toBe(6000)
    expect(planZoomTiles({ ...view, dispW: 9000, dispH: 6000 }, 6000, 4000, 2)!.outputWidth).toBe(6000)
  })

  it("covers exactly the visible window plus half a tile, centre first", () => {
    const plan = planZoomTiles(view, 6000, 4000, 1)!
    // Centred view: x 860..2140, y 600..1400 (output px = CSS px at scale 1).
    expect(plan.visible).toEqual({ x: 860, y: 600, width: 1280, height: 800 })
    const m = ZOOM_TILE_PX / 2
    for (const t of plan.tiles) {
      expect(t.x % ZOOM_TILE_PX).toBe(0)
      expect(t.x + t.width).toBeGreaterThan(860 - m)
      expect(t.x).toBeLessThan(2140 + m)
      expect(t.y + t.height).toBeGreaterThan(600 - m)
      expect(t.y).toBeLessThan(1400 + m)
    }
    const centre = plan.tiles[0]
    expect(Math.abs(centre.x + centre.width / 2 - 1500)).toBeLessThanOrEqual(ZOOM_TILE_PX)
    expect(new Set(plan.tiles.map(t => zoomTileKey(plan.outputWidth, t))).size).toBe(plan.tiles.length)
  })

  it("follows the pan, on the same grid", () => {
    const a = planZoomTiles(view, 6000, 4000, 1)!
    const b = planZoomTiles({ ...view, panX: -500 }, 6000, 4000, 1)!
    expect(b.visible.x).toBe(a.visible.x + 500)
    const keys = new Set(a.tiles.map(t => zoomTileKey(a.outputWidth, t)))
    expect(b.tiles.some(t => keys.has(zoomTileKey(b.outputWidth, t)))).toBe(true)
  })

  it("clips the last tiles to the frame and stays inside it", () => {
    const plan = planZoomTiles({ ...view, panX: 5000, panY: 5000 }, 6000, 4000, 1)
    expect(plan).toBeNull() // panned fully off the frame
    const edge = planZoomTiles({ ...view, panX: -1000, panY: -600 }, 6000, 4000, 1)!
    for (const t of edge.tiles) {
      expect(t.x + t.width).toBeLessThanOrEqual(edge.outputWidth)
      expect(t.y + t.height).toBeLessThanOrEqual(edge.outputHeight)
    }
  })

  it("returns null without a container or a frame", () => {
    expect(planZoomTiles({ ...view, containerW: 0 }, 6000, 4000, 1)).toBeNull()
    expect(planZoomTiles(view, 0, 0, 1)).toBeNull()
  })
})

describe("zoomHaloPx (ADR-0026 / ADR-0049)", () => {
  const s = createDefaultEditSettings()
  s.sharpening = { ...s.sharpening, amount: 60, radius: 2 }
  const src = { width: 6000, height: 4000 }

  it("equals the export's halo for the same output size", () => {
    expect(zoomHaloPx(s, src, src, 6000)).toBe(computeHaloPx(s, 3.125))
  })

  it("is the unscaled halo at the preview's own resolution", () => {
    expect(zoomHaloPx(s, { width: 1920, height: 1280 }, src, 6000)).toBe(computeHaloPx(s, 1))
  })

  it("grows with the output scale", () => {
    const half = zoomHaloPx(s, { width: 3000, height: 2000 }, src, 6000)
    expect(half).toBeGreaterThan(zoomHaloPx(s, { width: 1920, height: 1280 }, src, 6000))
    expect(half).toBeLessThan(zoomHaloPx(s, src, src, 6000))
  })
})

describe("onlyAddsSpots", () => {
  const spot = (x: number) => ({ id: String(x), x }) as never
  it("allows appended spots and nothing else", () => {
    expect(onlyAddsSpots([spot(1)], [spot(1), spot(2)])).toBe(true)
    expect(onlyAddsSpots([spot(1)], [spot(1)])).toBe(true)
    expect(onlyAddsSpots([spot(1), spot(2)], [spot(1)])).toBe(false)
    expect(onlyAddsSpots([spot(1)], [spot(3)])).toBe(false)
  })
})

describe("ZoomTileCache", () => {
  /** A 128 x 128 tile (64 KB) with a bitmap whose close is observable. */
  const tile = (outputWidth = 1000, x = 0) => ({
    outputWidth,
    rect: { x, y: 0, width: 128, height: 128 },
    bitmap: { close: vi.fn() } as unknown as ImageBitmap
  })

  it("evicts the least recently used tiles over its budget and closes them", () => {
    const cache = new ZoomTileCache(3 * 128 * 128 * 4)
    const [a, b, c, d] = [tile(1000, 0), tile(1000, 128), tile(1000, 256), tile(1000, 384)]
    cache.put("a", a)
    cache.put("b", b)
    cache.put("c", c)
    cache.touch(["a"]) // a is now newer than b
    cache.put("d", d)
    expect(cache.has("b")).toBe(false)
    expect(b.bitmap.close).toHaveBeenCalledTimes(1)
    expect(["a", "c", "d"].every(k => cache.has(k))).toBe(true)
    expect(cache.bytes).toBe(3 * 128 * 128 * 4)
  })

  it("never evicts the tile just stored, and replaces a tile under the same key", () => {
    const cache = new ZoomTileCache(10)
    const a = tile()
    cache.put("a", a)
    expect(cache.has("a")).toBe(true)
    const a2 = tile()
    cache.put("a", a2)
    expect(a.bitmap.close).toHaveBeenCalledTimes(1)
    expect(cache.size).toBe(1)
  })

  it("drops everything when the render signature changes, and not otherwise", () => {
    const cache = new ZoomTileCache()
    expect(cache.setEpoch("photo:1")).toBe(false)
    const a = tile()
    cache.put("a", a)
    expect(cache.setEpoch("photo:1")).toBe(false)
    expect(cache.size).toBe(1)
    expect(cache.setEpoch("photo:2")).toBe(true)
    expect(cache.size).toBe(0)
    expect(cache.bytes).toBe(0)
    expect(a.bitmap.close).toHaveBeenCalledTimes(1)
  })

  it("lists the finest scale last so it paints over a stale coarser one", () => {
    const cache = new ZoomTileCache()
    cache.put("fine", tile(6000))
    cache.put("coarse", tile(3000))
    expect(cache.entries().map(t => t.outputWidth)).toEqual([3000, 6000])
  })
})
