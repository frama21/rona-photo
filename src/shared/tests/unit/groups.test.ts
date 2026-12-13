import { describe, it, expect } from "vitest"
import { groupMasks, combineModeOf } from "@/shared/entities/masks/helpers/groups.helpers"
import type { Mask, CombineMode } from "@/shared/entities/masks/types/masks.types"
import { createDefaultMaskAdjustments } from "@/shared/entities/edit-settings"

function mask(id: string, combineMode?: CombineMode): Mask {
  return {
    id,
    name: id,
    kind: "radial",
    enabled: true,
    invert: false,
    density: 100,
    refineExpand: 0,
    refineSmooth: 0,
    combineMode,
    adjustments: createDefaultMaskAdjustments(),
    cx: 0.5,
    cy: 0.5,
    rx: 0.3,
    ry: 0.3,
    angle: 0,
    feather: 50
  }
}

describe("groupMasks", () => {
  it("treats a missing combineMode as 'new'", () => {
    expect(combineModeOf(mask("a"))).toBe("new")
    const groups = groupMasks([mask("a"), mask("b")])
    expect(groups).toHaveLength(2)
    expect(groups.map(g => g.base.id)).toEqual(["a", "b"])
    expect(groups.every(g => g.components.length === 0)).toBe(true)
  })

  it("folds non-'new' masks into the preceding group as components", () => {
    const groups = groupMasks([
      mask("base1", "new"),
      mask("add1", "add"),
      mask("sub1", "subtract"),
      mask("base2", "new"),
      mask("int1", "intersect")
    ])
    expect(groups).toHaveLength(2)
    expect(groups[0].base.id).toBe("base1")
    expect(groups[0].components.map(c => c.id)).toEqual(["add1", "sub1"])
    expect(groups[1].base.id).toBe("base2")
    expect(groups[1].components.map(c => c.id)).toEqual(["int1"])
  })

  it("makes a leading non-'new' mask its own group base (nothing to combine into)", () => {
    const groups = groupMasks([mask("a", "add"), mask("b", "intersect")])
    expect(groups).toHaveLength(1)
    expect(groups[0].base.id).toBe("a")
    expect(groups[0].components.map(c => c.id)).toEqual(["b"])
  })

  it("returns no groups for an empty list", () => {
    expect(groupMasks([])).toEqual([])
  })
})
