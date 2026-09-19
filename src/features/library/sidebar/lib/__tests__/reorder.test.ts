import { describe, it, expect } from "vitest"
import { reorderedIds } from "../reorder"
import { BOOLEAN_FIELDS, coerceRuleValue } from "../smart-rules"

describe("reorderedIds", () => {
  it("moves the dragged id into the target slot, in both directions", () => {
    expect(reorderedIds(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"])
    expect(reorderedIds(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"])
  })
  it("returns the same list for unknown ids or a self-drop, without mutating", () => {
    const ids = ["a", "b"]
    expect(reorderedIds(ids, "a", "a")).toBe(ids)
    expect(reorderedIds(ids, "x", "a")).toBe(ids)
    expect(reorderedIds(ids, "a", "x")).toBe(ids)
    expect(ids).toEqual(["a", "b"])
  })
})

describe("coerceRuleValue", () => {
  it("parses booleans, numbers and text by field", () => {
    expect(coerceRuleValue("isRaw", " TRUE ")).toBe(true)
    expect(coerceRuleValue("processed", "no")).toBe(false)
    expect(coerceRuleValue("rating", "4")).toBe(4)
    expect(coerceRuleValue("iso", "3200")).toBe(3200)
    expect(coerceRuleValue("camera", "Sony")).toBe("Sony")
    expect(BOOLEAN_FIELDS.has("isRaw")).toBe(true)
  })
})
