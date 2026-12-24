import { fileTypeName, formatBadge } from "@/core/entities/image-record"
import { describe, it, expect } from "bun:test"
import { isNearDuplicate, phashDistance } from "../../../image-record/helpers/image.helpers"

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

describe("isNearDuplicate", () => {
  const known = new Set(["0000000000000000", "ffff0000ffff0000"])
  it("matches exactly, and within the allowed bits", () => {
    expect(isNearDuplicate("ffff0000ffff0000", known, 0)).toBe(true)
    expect(isNearDuplicate("0000000000000003", known, 2)).toBe(true)
  })
  it("does not match beyond the allowed bits, or with bits = 0 for anything but an exact hash", () => {
    expect(isNearDuplicate("0000000000000007", known, 2)).toBe(false)
    expect(isNearDuplicate("0000000000000001", known, 0)).toBe(false)
  })
  it("never matches an empty hash", () => {
    expect(isNearDuplicate("", new Set([""]), 64)).toBe(false)
  })
})

describe("fileTypeName / formatBadge", () => {
  const photo = (mimeType: string, fileName = "a.jxl", isRaw = false) => ({ mimeType, fileName, isRaw })

  it("keeps a MIME type that says what the file is", () => {
    expect(fileTypeName(photo("image/jpeg", "a.jfif"))).toBe("image/jpeg")
    expect(formatBadge(photo("image/jpeg", "a.jfif"))).toBe("JPEG")
  })

  it.each(["", "application/octet-stream"])("shows the extension when the MIME type is %p", mimeType => {
    expect(fileTypeName(photo(mimeType))).toBe("JXL")
    expect(formatBadge(photo(mimeType))).toBe("JXL")
  })

  it("has a generic badge for a file with neither", () => {
    expect(fileTypeName(photo("", "noext"))).toBe("")
    expect(formatBadge(photo("", "noext"))).toBe("IMAGE")
  })

  it("names a RAW photo RAW", () => {
    expect(formatBadge(photo("application/octet-stream", "a.cr2", true))).toBe("RAW")
  })
})
