/** Size/depth guards before parsing untrusted input (SRS-NFR-018). */
import { describe, it, expect } from "vitest"
import { assertSize, isWithinJsonDepth, InputLimitError } from "@/shared/services/input-limits.service"

describe("assertSize", () => {
  it("passes when within the limit", () => {
    expect(() => assertSize(10, 100, "thing")).not.toThrow()
    expect(() => assertSize(100, 100, "thing")).not.toThrow()
  })

  it("throws InputLimitError with a message naming what was too large", () => {
    expect(() => assertSize(101, 100, "Preset file")).toThrow(InputLimitError)
    expect(() => assertSize(101, 100, "Preset file")).toThrow(/Preset file/)
  })
})

describe("isWithinJsonDepth", () => {
  it("is true for scalars and shallow objects/arrays", () => {
    expect(isWithinJsonDepth(1, 0)).toBe(true)
    expect(isWithinJsonDepth({ a: 1 }, 1)).toBe(true)
    expect(isWithinJsonDepth([1, 2, [3]], 1)).toBe(false)
  })

  it("is false once nesting exceeds the max", () => {
    let deep: unknown = 1
    for (let i = 0; i < 20; i++) deep = { child: deep }
    expect(isWithinJsonDepth(deep, 16)).toBe(false)
    expect(isWithinJsonDepth(deep, 20)).toBe(true)
  })

  it("doesn't blow the call stack on a maximally-nested input (iterative, not recursive)", () => {
    let deep: unknown = 1
    for (let i = 0; i < 50_000; i++) deep = { child: deep }
    expect(() => isWithinJsonDepth(deep, 16)).not.toThrow()
    expect(isWithinJsonDepth(deep, 16)).toBe(false)
  })
})
