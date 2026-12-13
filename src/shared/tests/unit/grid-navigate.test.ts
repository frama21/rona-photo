import { describe, it, expect } from "vitest"
import { gridNavigate } from "@/shared/helpers/virtual-grid.helpers"

// 10 cells in 4 columns:  0 1 2 3 / 4 5 6 7 / 8 9
const opts = { columns: 4, count: 10, pageRows: 2 }

describe("gridNavigate (SRS-LIB-004, TC-073)", () => {
  it("arrows move by cell; left and right run on through the rows, up and down keep the column", () => {
    expect(gridNavigate(5, "ArrowRight", opts)).toBe(6)
    expect(gridNavigate(7, "ArrowRight", opts)).toBe(8)
    expect(gridNavigate(4, "ArrowLeft", opts)).toBe(3)
    expect(gridNavigate(5, "ArrowDown", opts)).toBe(9)
    expect(gridNavigate(5, "ArrowUp", opts)).toBe(1)
  })

  it("stops at the ends instead of wrapping around or landing on a hole", () => {
    expect(gridNavigate(0, "ArrowLeft", opts)).toBe(0)
    expect(gridNavigate(9, "ArrowRight", opts)).toBe(9)
    expect(gridNavigate(2, "ArrowUp", opts)).toBe(2)
    expect(gridNavigate(6, "ArrowDown", opts)).toBe(9) // no cell below 6: the last cell of the short row
    expect(gridNavigate(9, "ArrowDown", opts)).toBe(9)
  })

  it("PageUp/PageDown move by a viewport of rows, Home/End go to the first and last cell", () => {
    expect(gridNavigate(1, "PageDown", opts)).toBe(9)
    expect(gridNavigate(9, "PageUp", opts)).toBe(1)
    expect(gridNavigate(1, "PageUp", opts)).toBe(1)
    expect(gridNavigate(5, "Home", opts)).toBe(0)
    expect(gridNavigate(5, "End", opts)).toBe(9)
  })

  it("ignores other keys and an empty grid", () => {
    expect(gridNavigate(3, "a", opts)).toBeNull()
    expect(gridNavigate(0, "ArrowDown", { columns: 4, count: 0, pageRows: 2 })).toBeNull()
  })
})
