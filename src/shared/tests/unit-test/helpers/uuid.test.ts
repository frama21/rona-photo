import { afterEach, describe, expect, it } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { uuid } from "@/shared/helpers"

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

afterEach(() => unstubAllGlobals())

describe("uuid", () => {
  it("uses crypto.randomUUID where it exists", () => {
    stubGlobal("crypto", { randomUUID: () => "11111111-2222-4333-8444-555555555555" })
    expect(uuid()).toBe("11111111-2222-4333-8444-555555555555")
  })

  it("builds a well-formed v4 id without crypto.randomUUID (insecure contexts), different each time", () => {
    stubGlobal("crypto", {})
    const ids = new Set(Array.from({ length: 50 }, () => uuid()))
    expect(ids.size).toBe(50)
    for (const id of ids) expect(id).toMatch(V4)
  })
})
