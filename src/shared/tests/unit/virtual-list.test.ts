/** Virtualisation core (SRS-LIB-001, LIB-002): example and randomized property tests, no DOM. */
import { describe, it, expect } from "vitest"
import { computeRange, scrollOffsetFor } from "@/shared/helpers/virtual-list.helpers"
import { computeGridLayout } from "@/shared/helpers/virtual-grid.helpers"

/** Deterministic PRNG so failures reproduce. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
}

describe("computeRange", () => {
  const base = { count: 1000, itemSize: 100, viewportSize: 500, overscan: 2 }

  it("renders the visible items plus overscan", () => {
    expect(computeRange({ ...base, scrollOffset: 0 })).toEqual({ start: 0, end: 6, totalSize: 100_000 })
    expect(computeRange({ ...base, scrollOffset: 1000 })).toMatchObject({ start: 8, end: 16 })
    expect(computeRange({ ...base, scrollOffset: 1050 })).toMatchObject({ start: 8, end: 17 }) // partly visible rows count
  })

  it("clamps at both ends and past the end of the content", () => {
    expect(computeRange({ ...base, scrollOffset: -50 }).start).toBe(0)
    const end = computeRange({ ...base, scrollOffset: 10 ** 9 })
    expect(end.end).toBe(999)
    expect(end.start).toBeGreaterThanOrEqual(993) // last visible 995 minus overscan 2
  })

  it("is empty (never NaN) for nothing to show or an unmeasured viewport", () => {
    for (const bad of [{ count: 0 }, { itemSize: 0 }, { viewportSize: 0 }, { itemSize: NaN }]) {
      const r = computeRange({ ...base, scrollOffset: 0, ...bad })
      expect(r.end < r.start).toBe(true)
      expect(Number.isFinite(r.totalSize)).toBe(true)
    }
    expect(computeRange({ ...base, count: 3, viewportSize: 10_000, scrollOffset: 0 })).toMatchObject({
      start: 0,
      end: 2
    })
  })

  it("property: covers the viewport, stays in bounds, is bounded, and is monotonic in the scroll offset", () => {
    const rand = rng(7)
    for (let n = 0; n < 500; n++) {
      const count = 1 + Math.floor(rand() * 20_000)
      const itemSize = 20 + rand() * 300
      const viewportSize = 100 + rand() * 1500
      const overscan = Math.floor(rand() * 8)
      const offset = rand() * count * itemSize * 1.1
      const r = computeRange({ count, itemSize, viewportSize, overscan, scrollOffset: offset })
      expect(r.start).toBeGreaterThanOrEqual(0)
      expect(r.end).toBeLessThanOrEqual(count - 1)
      // every pixel of the (clamped) viewport is covered by a rendered item
      const eff = Math.min(Math.max(0, offset), Math.max(0, count * itemSize - viewportSize))
      expect(r.start * itemSize).toBeLessThanOrEqual(eff + 1e-6)
      expect((r.end + 1) * itemSize).toBeGreaterThanOrEqual(Math.min(eff + viewportSize, count * itemSize) - 1e-6)
      // rendered count is bounded by the viewport, not by the catalogue size
      expect(r.end - r.start + 1).toBeLessThanOrEqual(Math.ceil(viewportSize / itemSize) + 2 * overscan + 2)
      // scrolling further never moves the window backwards
      const later = computeRange({ count, itemSize, viewportSize, overscan, scrollOffset: offset + rand() * 500 })
      expect(later.start).toBeGreaterThanOrEqual(r.start)
      expect(later.end).toBeGreaterThanOrEqual(r.end)
    }
  })

  it("10,008 photos in a 6-column grid render a bounded number of rows (SRS-LIB-002)", () => {
    const rows = Math.ceil(10_008 / 6)
    const r = computeRange({ count: rows, itemSize: 190, viewportSize: 900, scrollOffset: 40_000, overscan: 4 })
    // ceil(900/190)=5 visible (+1 partial) + 2*4 overscan rows, independent of the 1,668 rows total
    expect(r.end - r.start + 1).toBeLessThanOrEqual(14)
  })
})

describe("scrollOffsetFor", () => {
  const o = { itemSize: 100, viewportSize: 500, count: 100 }

  it("auto: no movement when fully visible, minimal movement otherwise", () => {
    expect(scrollOffsetFor(3, { ...o, scrollOffset: 200 })).toBe(200)
    expect(scrollOffsetFor(1, { ...o, scrollOffset: 200 })).toBe(100) // above: align to its start
    expect(scrollOffsetFor(9, { ...o, scrollOffset: 200 })).toBe(500) // below: align its end to the viewport end
  })

  it("start / center / end alignments, clamped to the scrollable range", () => {
    expect(scrollOffsetFor(10, { ...o, scrollOffset: 0, align: "start" })).toBe(1000)
    expect(scrollOffsetFor(10, { ...o, scrollOffset: 0, align: "center" })).toBe(800)
    expect(scrollOffsetFor(10, { ...o, scrollOffset: 0, align: "end" })).toBe(600)
    expect(scrollOffsetFor(0, { ...o, scrollOffset: 900, align: "center" })).toBe(0)
    expect(scrollOffsetFor(99, { ...o, scrollOffset: 0, align: "start" })).toBe(9500) // max = 10000 - 500
  })

  it("property: the target index is always inside the viewport after scrolling (auto)", () => {
    const rand = rng(11)
    for (let n = 0; n < 300; n++) {
      const count = 5 + Math.floor(rand() * 5000)
      const itemSize = 30 + rand() * 150 // smaller than the viewport, else it cannot fit
      const viewportSize = 200 + rand() * 1000
      const index = Math.floor(rand() * count)
      const cur = rand() * count * itemSize
      const t = scrollOffsetFor(index, { itemSize, viewportSize, count, scrollOffset: cur })
      const start = index * itemSize
      expect(t).toBeGreaterThanOrEqual(0)
      expect(start).toBeGreaterThanOrEqual(t - 1e-6)
      expect(start + itemSize).toBeLessThanOrEqual(t + viewportSize + 1e-6)
    }
  })
})

describe("computeGridLayout", () => {
  const base = { padding: 8, gap: 8, minColumns: 2, metaHeight: 28, count: 100 }

  it("fills the row exactly with stretched cells", () => {
    const l = computeGridLayout({ ...base, width: 1000, targetCellWidth: 175 })
    expect(l.columns).toBe(5)
    expect(l.columns * l.cellWidth + 8 * 4 + 16).toBeCloseTo(1000)
    expect(l.rowHeight).toBeCloseTo(l.cellWidth + 28)
    expect(l.rowCount).toBe(20)
  })

  it("never drops below the minimum column count, and survives an unmeasured width", () => {
    expect(computeGridLayout({ ...base, width: 200, targetCellWidth: 175 }).columns).toBe(2)
    const zero = computeGridLayout({ ...base, width: 0, targetCellWidth: 175 })
    expect(zero.columns).toBe(2)
    expect(Number.isFinite(zero.rowHeight)).toBe(true)
  })

  it("row count covers every item", () => {
    for (const count of [0, 1, 5, 99, 10_008]) {
      const l = computeGridLayout({ ...base, count, width: 1200, targetCellWidth: 200 })
      expect(l.rowCount * l.columns).toBeGreaterThanOrEqual(count)
      expect((l.rowCount - 1) * l.columns).toBeLessThan(Math.max(1, count))
    }
  })
})
