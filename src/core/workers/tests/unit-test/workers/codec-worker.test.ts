/** The codec worker against a fake worker scope, with its real handler. */
import { beforeAll, describe, expect, it, vi } from "bun:test"
import { stubGlobal } from "@/test/globals"

const ctx = {
  onmessage: null as unknown as (e: { data: unknown }) => Promise<void>,
  postMessage: vi.fn()
}

beforeAll(async () => {
  stubGlobal("self", ctx)
  await import("../../../codec.worker")
})

describe("codec worker", () => {
  it("transfers the result back instead of copying it", async () => {
    // Not a DNG: there is nothing to expand, so the file comes back as it is.
    const buffer = new ArrayBuffer(8)
    await ctx.onmessage({ data: { type: "expand-dng", buffer } })
    expect(ctx.postMessage).toHaveBeenLastCalledWith({ type: "dng", buffer }, [buffer])
  })

  it("replies with the error instead of dying", async () => {
    await ctx.onmessage({ data: null })
    expect(ctx.postMessage).toHaveBeenLastCalledWith({ type: "error", message: expect.any(String) }, [])
  })
})
