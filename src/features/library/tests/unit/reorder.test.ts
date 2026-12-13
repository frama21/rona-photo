import { describe, it, expect } from "vitest"
import { moveDirectionForKey, moveIds, reorderedIds } from "../../helpers/reorder.helpers"
import { coerceRuleValue } from "../../helpers/smart-rules.helpers"
import { BOOLEAN_FIELDS } from "@/features/library/constants/smart-rules.constants"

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

describe("moveIds (SRS-CTL-014, TC-069)", () => {
  const ids = ["a", "b", "c", "d"]
  it("moves one step or to an end and reports the new 1-based position", () => {
    expect(moveIds(ids, "c", "up")).toEqual({ ids: ["a", "c", "b", "d"], position: 2, changed: true })
    expect(moveIds(ids, "b", "down")).toEqual({ ids: ["a", "c", "b", "d"], position: 3, changed: true })
    expect(moveIds(ids, "c", "top")).toEqual({ ids: ["c", "a", "b", "d"], position: 1, changed: true })
    expect(moveIds(ids, "b", "bottom")).toEqual({ ids: ["a", "c", "d", "b"], position: 4, changed: true })
  })
  it("does nothing at the ends or for an unknown id, and never mutates", () => {
    expect(moveIds(ids, "a", "up").changed).toBe(false)
    expect(moveIds(ids, "d", "down")).toEqual({ ids, position: 4, changed: false })
    expect(moveIds(ids, "a", "top").changed).toBe(false)
    expect(moveIds(ids, "x", "up")).toEqual({ ids, position: 0, changed: false })
    expect(ids).toEqual(["a", "b", "c", "d"])
  })
  it("maps Alt+arrows to a direction", () => {
    expect(moveDirectionForKey({ key: "ArrowUp", altKey: true, shiftKey: false })).toBe("up")
    expect(moveDirectionForKey({ key: "ArrowDown", altKey: true, shiftKey: true })).toBe("bottom")
    expect(moveDirectionForKey({ key: "ArrowUp", altKey: false, shiftKey: false })).toBeNull()
    expect(moveDirectionForKey({ key: "a", altKey: true, shiftKey: false })).toBeNull()
  })
})
