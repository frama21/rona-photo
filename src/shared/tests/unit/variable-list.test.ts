import { describe, it, expect } from "vitest"
import { rowOffsets, visibleRows } from "@/shared/helpers/variable-list.helpers"

describe("variable list", () => {
  const offsets = rowOffsets([100, 50, 200, 100], 10)
  it("sums heights and gaps", () => {
    expect(offsets).toEqual([0, 110, 170, 380, 490])
  })
  it("picks the rows in view plus overscan", () => {
    expect(visibleRows(offsets, 120, 100, 0)).toEqual({ start: 1, end: 2 })
    expect(visibleRows(offsets, 120, 100, 1)).toEqual({ start: 0, end: 3 })
  })
  it("is empty without rows or a viewport", () => {
    expect(visibleRows([0], 0, 100, 2).end).toBe(-1)
    expect(visibleRows(offsets, 0, 0, 2).end).toBe(-1)
  })
})
