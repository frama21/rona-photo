/** What the codec worker answers to each job. */
import { describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"

const expandDng = vi.fn(async (buffer: ArrayBuffer) => new ArrayBuffer(buffer.byteLength * 2))
await mockModule("@/core/codecs/decode/services/dng-expand.service", () => ({ expandDng }))
const { handleCodecRequest } = await import("../../../decode/services/codec-worker.service")

const job = () => ({ type: "expand-dng" as const, buffer: new ArrayBuffer(4) })

describe("handleCodecRequest", () => {
  it("replies with the expanded file and transfers it", async () => {
    const { reply, transfer } = await handleCodecRequest(job())
    expect(reply).toMatchObject({ type: "dng" })
    expect(transfer).toEqual([(reply as { buffer: ArrayBuffer }).buffer])
    expect(transfer[0]).toHaveProperty("byteLength", 8)
  })

  it.each([
    [new Error("truncated"), "truncated"],
    ["out of memory", "out of memory"]
  ])("turns a failure (%s) into an error reply", async (failure, message) => {
    expandDng.mockRejectedValueOnce(failure)
    expect(await handleCodecRequest(job())).toEqual({ reply: { type: "error", message }, transfer: [] })
  })
})
