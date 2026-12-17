import "@/test/node-env"
import { describe, expect, it, vi } from "bun:test"
import { confirm } from "../confirm"

/** A stand-in for the SDK's low-level server: what the client advertises and what it answers. */
const server = (elicitation: boolean, answer: () => unknown) =>
  ({
    getClientCapabilities: () => (elicitation ? { elicitation: {} } : {}),
    elicitInput: vi.fn(async () => answer())
  }) as never

describe("confirm (elicitation)", () => {
  it("passes on an accepted yes", async () => {
    const s = server(true, () => ({ action: "accept", content: { confirm: true } }))
    await expect(confirm(s, "Move 12 photos?")).resolves.toBeUndefined()
  })

  it("is DENIED when the client cannot ask", async () => {
    const s = server(false, () => ({ action: "accept", content: { confirm: true } }))
    await expect(confirm(s, "Reset?")).rejects.toHaveProperty("code", "DENIED")
    expect((s as unknown as { elicitInput: ReturnType<typeof vi.fn> }).elicitInput).not.toHaveBeenCalled()
  })

  it.each([
    ["decline", { action: "decline" }],
    ["cancel", { action: "cancel" }],
    ["accept with no", { action: "accept", content: { confirm: false } }],
    ["accept with nothing", { action: "accept" }]
  ])("is DENIED on %s", async (_name, answer) => {
    await expect(
      confirm(
        server(true, () => answer),
        "Reset?"
      )
    ).rejects.toHaveProperty("code", "DENIED")
  })

  it("is DENIED when asking fails", async () => {
    await expect(
      confirm(
        server(true, () => {
          throw new Error("boom")
        }),
        "Reset?"
      )
    ).rejects.toHaveProperty("code", "DENIED")
  })
})
