import { describe, it, expect } from "vitest"
import { computeTileGrid, seamWeight } from "../../ai/services/ai-image-ops.service"

describe("computeTileGrid", () => {
  it("returns a single full-size tile for sources smaller than tileSize", () => {
    const tiles = computeTileGrid(100, 80, 224, 16)
    expect(tiles).toEqual([{ x: 0, y: 0, w: 100, h: 80 }])
  })

  it("covers the source exactly (every pixel belongs to at least one tile)", () => {
    const width = 500
    const height = 300
    const tiles = computeTileGrid(width, height, 224, 16)

    const covered = new Uint8Array(width * height)
    for (const { x, y, w, h } of tiles) {
      // Tiles never spill outside the source.
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x + w).toBeLessThanOrEqual(width)
      expect(y + h).toBeLessThanOrEqual(height)
      for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) covered[py * width + px] = 1
      }
    }
    expect(covered.every(v => v === 1)).toBe(true)
  })

  it("overlaps neighboring tiles by at least the requested overlap", () => {
    const tileSize = 224
    const overlap = 16
    const tiles = computeTileGrid(1000, tileSize, tileSize, overlap)

    const xs = [...new Set(tiles.map(t => t.x))].sort((a, b) => a - b)
    expect(xs.length).toBeGreaterThan(1)
    for (let i = 1; i < xs.length; i++) {
      const prevEnd = xs[i - 1] + tileSize
      expect(prevEnd - xs[i]).toBeGreaterThanOrEqual(overlap)
    }
  })

  it("pins the trailing tile to the far edge without duplicating starts", () => {
    const tiles = computeTileGrid(230, 230, 224, 16)
    const xs = [...new Set(tiles.map(t => t.x))].sort((a, b) => a - b)
    expect(xs).toEqual([0, 6]) // 230 - 224 = 6
    expect(tiles).toHaveLength(4)
  })

  it("handles a source exactly one tile wide", () => {
    const tiles = computeTileGrid(224, 224, 224, 16)
    expect(tiles).toEqual([{ x: 0, y: 0, w: 224, h: 224 }])
  })
})

describe("seamWeight", () => {
  it("sums to 1 for the two tiles meeting across an overlap band", () => {
    for (const overlap of [1, 2, 8, 16, 33]) {
      for (let i = 0; i < overlap; i++) {
        // Incoming tile's weight at band position i plus the outgoing tile's
        // weight at its mirrored position must blend to unity.
        const sum = seamWeight(i, overlap) + seamWeight(overlap - 1 - i, overlap)
        expect(sum).toBeCloseTo(1, 10)
      }
    }
  })

  it("increases monotonically into the tile and never hits 0 or 1", () => {
    const overlap = 16
    let prev = 0
    for (let i = 0; i < overlap; i++) {
      const w = seamWeight(i, overlap)
      expect(w).toBeGreaterThan(0)
      expect(w).toBeLessThan(1)
      expect(w).toBeGreaterThan(prev)
      prev = w
    }
  })

  it("returns full weight when there is no overlap", () => {
    expect(seamWeight(0, 0)).toBe(1)
    expect(seamWeight(5, 0)).toBe(1)
  })
})
