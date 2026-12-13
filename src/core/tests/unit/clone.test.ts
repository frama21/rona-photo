import { describe, it, expect } from "vitest"
import { produce } from "immer"
import { deepClone } from "@/core/helpers/clone.helpers"

describe("deepClone", () => {
  it("clones plain data", () => {
    const src = { a: 1, nested: { list: [1, 2, 3] } }
    const copy = deepClone(src)
    expect(copy).toEqual(src)
    copy.nested.list.push(4)
    expect(src.nested.list).toHaveLength(3)
  })

  it("clones an immer draft (structuredClone alone throws on the Proxy)", () => {
    const base = { masks: [{ id: "a", density: 100 }] }
    let copy: typeof base | undefined
    produce(base, draft => {
      copy = deepClone(draft)
    })
    expect(copy).toEqual(base)
  })

  it("clones a plain array that still holds drafts", () => {
    // The regression that broke "delete mask": filter() inside a producer
    // returns a PLAIN array whose elements are still draft proxies.
    const base = { masks: [{ id: "a" }, { id: "b" }] }
    let copy: unknown
    produce(base, draft => {
      const plainArrayOfDrafts = draft.masks.filter(m => m.id !== "a")
      copy = deepClone(plainArrayOfDrafts)
    })
    expect(copy).toEqual([{ id: "b" }])
  })

  it("clones a plain object holding a draft value", () => {
    const base = { settings: { exposure: 1 } }
    let copy: unknown
    produce(base, draft => {
      copy = deepClone({ wrapped: draft.settings })
    })
    expect(copy).toEqual({ wrapped: { exposure: 1 } })
  })
})
