import { describe, it, expect } from "vitest"
import { phashDistance } from "@/shared/entities/image-record/helpers/image.helper"

describe("phashDistance", () => {
  it("is zero for identical hashes", () => {
    expect(phashDistance("ffff0000ffff0000", "ffff0000ffff0000")).toBe(0)
  })
  it("counts differing bits", () => {
    expect(phashDistance("0000000000000000", "0000000000000001")).toBe(1)
    expect(phashDistance("0000000000000000", "ffffffffffffffff")).toBe(64)
  })
  it("treats invalid/mismatched input as maximally distant", () => {
    expect(phashDistance("", "ffff")).toBe(64)
    expect(phashDistance("abc", "abcd")).toBe(64)
  })
})
