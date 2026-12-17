/** One job at a time, in call order; a failing job neither blocks nor fails the ones behind it. */
import { describe, expect, it } from "bun:test"
import { serialQueue } from "../../../serial-queue.helpers"

/** A promise the test settles by hand, so the order under test always happens. */
function gate<T = void>() {
  let open!: (value: T) => void
  let fail!: (err: unknown) => void
  const promise = new Promise<T>((resolve, reject) => {
    open = resolve
    fail = reject
  })
  return { promise, open, fail }
}
const settle = () => new Promise(r => setTimeout(r, 0))

describe("serialQueue", () => {
  it("starts a job only when the one before it ended, and returns each job's own result", async () => {
    const run = serialQueue()
    const first = gate<string>()
    const started: string[] = []
    const a = run(() => (started.push("a"), first.promise))
    const b = run(async () => (started.push("b"), "B"))
    await settle()
    expect(started).toEqual(["a"])
    first.open("A")
    expect(await a).toBe("A")
    expect(await b).toBe("B")
    expect(started).toEqual(["a", "b"])
  })

  it("a failing job rejects its own caller only", async () => {
    const run = serialQueue()
    const a = run(async () => {
      throw new Error("boom")
    })
    const b = run(() => "still runs")
    await expect(a).rejects.toThrow("boom")
    expect(await b).toBe("still runs")
  })

  it("queues are independent of each other", async () => {
    const held = gate()
    void serialQueue()(() => held.promise)
    expect(await serialQueue()(() => 1)).toBe(1)
    held.open()
  })
})
