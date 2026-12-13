import { describe, it, expect } from "vitest"
import { classifyGridChange } from "@/shared/helpers/grid-diff.helpers"

const m = (...ids: string[]) => new Map(ids.map((id, i) => [id, i]))

describe("classifyGridChange", () => {
  it("a sort moves the cells that stay on screen", () => {
    const c = classifyGridChange(m("a", "b", "c"), m("c", "b", "a"), () => true)
    expect(c.moved).toEqual([
      { id: "c", from: 2, to: 0 },
      { id: "a", from: 0, to: 2 }
    ])
    expect(c.entering).toEqual([])
    expect(c.leaving).toEqual([])
  })

  it("a filter or removal makes cells leave the list, and the ones behind them move up (or enter where they were)", () => {
    const inList = (id: string) => id !== "b"
    const c = classifyGridChange(m("a", "b", "c"), m("a", "c", "d"), inList)
    expect(c.leaving).toEqual([{ id: "b", from: 1 }])
    expect(c.moved).toEqual([{ id: "c", from: 2, to: 1 }])
    expect(c.entering).toEqual([{ id: "d", to: 2 }])
  })

  it("scrolling is not a change: cells appear on new positions and disappear while still in the list", () => {
    const c = classifyGridChange(
      m("a", "b", "c"),
      new Map([
        ["c", 2],
        ["d", 3],
        ["e", 4]
      ]),
      () => true
    )
    expect(c).toEqual({ moved: [], entering: [], leaving: [] })
  })

  it("nothing changes when nothing moved", () => {
    expect(classifyGridChange(m("a", "b"), m("a", "b"), () => true)).toEqual({
      moved: [],
      entering: [],
      leaving: []
    })
  })
})
