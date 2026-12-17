/** The linear worker against a fake worker scope, with its real handler. */
import { beforeAll, describe, expect, it, vi } from "bun:test"
import { stubGlobal } from "@/test/globals"

const ctx = {
  onmessage: null as unknown as (e: { data: unknown }) => Promise<void>,
  postMessage: vi.fn()
}

beforeAll(async () => {
  stubGlobal("self", ctx)
  await import("../../../linear.worker")
})

describe("linear worker", () => {
  it("answers the probe with nothing to transfer", async () => {
    await ctx.onmessage({ data: { type: "probe", id: 1 } })
    expect(ctx.postMessage).toHaveBeenLastCalledWith({ type: "probe", id: 1 }, [])
  })

  it("transfers the converted pixels back instead of copying them", async () => {
    await ctx.onmessage({
      data: {
        type: "to-linear",
        id: 2,
        data: new Uint16Array([65535, 0, 0]),
        width: 1,
        height: 1,
        colors: 3,
        color: { camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1], asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }
      }
    })
    const [reply, transfer] = ctx.postMessage.mock.lastCall!
    expect(reply).toMatchObject({ type: "linear", id: 2, image: { width: 1, height: 1 } })
    expect(transfer).toEqual([reply.image.data.buffer])
  })

  it("replies with the error instead of dying", async () => {
    await ctx.onmessage({ data: { type: "encode-cache", id: 3, image: null } })
    expect(ctx.postMessage).toHaveBeenLastCalledWith({ type: "error", id: 3, message: expect.any(String) }, [])
  })
})
