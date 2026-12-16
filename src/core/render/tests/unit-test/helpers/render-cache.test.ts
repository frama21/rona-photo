import { describe, it, expect, vi } from "vitest"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { createMask } from "../../../../entities/masks/services/factory.service"
import { groupMasks } from "../../../../entities/masks/helpers/groups.helpers"
import {
  acquireEntry,
  claimCoverageSlot,
  coverageKey,
  coverageSteps,
  foldCoverage,
  geometryKey,
  lookupCoverage
} from "../../../helpers/render-cache.helpers"
import { tileUniforms } from "../../../helpers/tile-uniforms.helpers"
import type { CoverageSlot, PoolEntry } from "../../../types/render-cache.types"

const tu = tileUniforms(null, 100, 50, true, 400, 200)

describe("acquireEntry", () => {
  it("reuses an entry, evicts the least recently used one past 2 and disposes it", () => {
    const pool: PoolEntry<string>[] = []
    const dispose = vi.fn()
    const create = vi.fn((k: string) => k)
    const get = (k: string) => acquireEntry(pool, k, () => create(k), dispose)
    get("a")
    get("b")
    get("a") // a is now the most recently used
    expect(create).toHaveBeenCalledTimes(2)
    get("c") // evicts b
    expect(dispose).toHaveBeenCalledExactlyOnceWith("b")
    expect(pool.map(e => e.key)).toEqual(["c", "a"])
  })
})

describe("geometryKey", () => {
  const key = (s = createDefaultEditSettings(), crop = true, cover = 1, v = 0) =>
    geometryKey(s, crop, tu, cover, 100, 50, v)

  it("ignores colour settings", () => {
    const s = createDefaultEditSettings()
    expect(key({ ...s, exposure: 2, temp: 9000, clarity: 40, vignette: { ...s.vignette, amount: -50 } })).toBe(
      key()
    )
  })

  it("changes with each input the geometry pass reads", () => {
    const s = createDefaultEditSettings()
    const base = key()
    expect(key({ ...s, geometry: { ...s.geometry, rotate: 3 } })).not.toBe(base)
    expect(key({ ...s, lensProfile: { ...s.lensProfile, distortion: 5 } })).not.toBe(base)
    expect(key({ ...s, defringe: { ...s.defringe, amount: 5 } })).not.toBe(base)
    expect(key({ ...s, crop: { ...s.crop, angle: 4 } })).not.toBe(base)
    expect(key(s, false)).not.toBe(base)
    expect(key(s, true, 1.2)).not.toBe(base)
    expect(key(s, true, 1, 1)).not.toBe(base)
    expect(geometryKey(s, true, tu, 1, 200, 100, 0)).not.toBe(base)
    expect(geometryKey(s, true, { ...tu, tile: [10, 0, 100, 50] }, 1, 100, 50, 0)).not.toBe(base)
  })

  it("ignores the crop while it is not applied", () => {
    const s = createDefaultEditSettings()
    expect(key({ ...s, crop: { ...s.crop, angle: 4 } }, false)).toBe(key(s, false))
  })
})

describe("coverageKey", () => {
  const masks = [createMask("linear", [], "m1"), createMask("radial", [], "m2")]
  const group = () => groupMasks(masks)[0]
  const keyOf = (g = group(), detail = 1, gen = () => undefined as number | undefined) =>
    coverageKey(
      g.base,
      coverageSteps(g, () => true),
      tu,
      detail,
      gen
    )

  it("ignores the group's adjustments", () => {
    const g = group()
    const edited = { ...g, base: { ...g.base, adjustments: { ...g.base.adjustments, exposure: 2 } } }
    expect(keyOf(edited)).toBe(keyOf(g))
  })

  it("changes with the shape, detail scale, tile and AI bitmap", () => {
    const g = group()
    const base = keyOf(g)
    expect(keyOf({ ...g, base: { ...g.base, density: 40 } })).not.toBe(base)
    expect(keyOf(g, 2)).not.toBe(base)
    expect(coverageKey(g.base, [], { ...tu, tile: [5, 0, 100, 50] }, 1, () => undefined)).not.toBe(
      coverageKey(g.base, [], tu, 1, () => undefined)
    )
    const ai = { ...g.base, id: "ai", kind: "ai-subject" } as unknown as typeof g.base
    const a = coverageKey(ai, [], tu, 1, () => 1)
    expect(coverageKey(ai, [], tu, 1, () => 2)).not.toBe(a)
  })
})

describe("coverage slots", () => {
  it("caps the cache, reuses unused slots and refuses when all were used this frame", () => {
    const cache = new Map<string, CoverageSlot<number>>()
    let made = 0
    const create = () => ++made
    expect(claimCoverageSlot(cache, "a", 1, create, 2)).toBe(1)
    expect(claimCoverageSlot(cache, "b", 1, create, 2)).toBe(2)
    expect(claimCoverageSlot(cache, "c", 1, create, 2)).toBeNull() // both used in frame 1
    expect(lookupCoverage(cache, "a", 2)).toBe(1)
    expect(claimCoverageSlot(cache, "c", 2, create, 2)).toBe(2) // b was not used in frame 2: reused
    expect(made).toBe(2)
    expect([...cache.keys()].sort()).toEqual(["a", "c"])
    expect(lookupCoverage(cache, "b", 2)).toBeUndefined()
  })
})

describe("foldCoverage", () => {
  const [m1, m2] = [createMask("linear", [], "a"), createMask("radial", [], "b")]

  it("ends in a scratch target without a destination, as before", () => {
    const calls: [string, string, string][] = []
    const out = foldCoverage(m1, [m2], ["s0", "s1"], null, (m, p, o) => calls.push([m.id, p, o]))
    expect(calls).toEqual([
      ["a", "s1", "s0"],
      ["b", "s0", "s1"]
    ])
    expect(out).toBe("s1")
  })

  it("writes the last pass into the destination", () => {
    const calls: [string, string, string][] = []
    expect(foldCoverage(m1, [m2], ["s0", "s1"], "D", (m, p, o) => calls.push([m.id, p, o]))).toBe("D")
    expect(calls.at(-1)).toEqual(["b", "s0", "D"])
    calls.length = 0
    expect(foldCoverage(m1, [], ["s0", "s1"], "D", (m, p, o) => calls.push([m.id, p, o]))).toBe("D")
    expect(calls).toEqual([["a", "s1", "D"]])
  })
})
