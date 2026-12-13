import { describe, it, expect } from "vitest"
import { sameIgnoringEdits } from "@/features/develop/helpers/use-editing-image.helpers"
import { makeImageRecord } from "../../../../../tests/factories"

describe("sameIgnoringEdits", () => {
  const a = makeImageRecord("a")

  it("ignores the fields every edit rewrites", () => {
    const edited = {
      ...a,
      editSettings: structuredClone(a.editSettings),
      masks: [],
      editedAt: "2027-01-01",
      processed: true
    }
    expect(sameIgnoringEdits(a, edited)).toBe(true)
  })

  it("notices any other change, including added or removed keys", () => {
    expect(sameIgnoringEdits(a, { ...a, rating: 5 })).toBe(false)
    expect(sameIgnoringEdits(a, { ...a, colorLabel: "red" })).toBe(false)
    expect(sameIgnoringEdits(a, { ...a, fileName: "other.jpg" })).toBe(false)
    expect(sameIgnoringEdits(a, { ...a, extra: 1 } as never)).toBe(false)
  })
})
