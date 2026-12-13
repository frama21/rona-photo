import { describe, it, expect } from "vitest"
import { errorMessage } from "@/core/helpers/error-message.helpers"

describe("errorMessage", () => {
  it("reads Errors, strings and message-bearing objects", () => {
    expect(errorMessage(new Error("boom"))).toBe("boom")
    expect(errorMessage("plain")).toBe("plain")
    expect(errorMessage({ message: "from an object" })).toBe("from an object")
  })
  it("survives what IndexedDB rejects with (null) and other odd reasons", () => {
    expect(errorMessage(null)).toBe("Unknown error")
    expect(errorMessage(undefined, "nothing")).toBe("nothing")
    expect(errorMessage(42)).toBe("Unknown error")
    expect(errorMessage(new Error(""))).toBe("Unknown error")
  })
})
