/** The queue in front of LibRaw: foreground first, background dropped or stopped when nobody wants it. */
import { describe, it, expect, vi, beforeEach } from "vitest"

beforeEach(() => vi.resetModules())

/** A job whose completion the test controls; rejects when its abort signal fires. */
function controlled() {
  let finish!: () => void
  let started = false
  const job = (abort: AbortSignal) =>
    new Promise<string>((resolve, reject) => {
      started = true
      finish = () => resolve("done")
      abort.addEventListener("abort", () => reject(new DOMException("stopped", "AbortError")), { once: true })
    })
  return {
    job,
    finish: () => finish(),
    get started() {
      return started
    }
  }
}

const load = () => import("@/core/codecs/decode/services/decode-queue.service")

describe("enqueueDecode", () => {
  it("runs one decode at a time, oldest first among equals", async () => {
    const { enqueueDecode } = await load()
    const order: string[] = []
    const a = controlled()
    const b = controlled()
    const pa = enqueueDecode(a.job).then(() => order.push("a"))
    const pb = enqueueDecode(b.job).then(() => order.push("b"))
    await Promise.resolve()
    expect([a.started, b.started]).toEqual([true, false])
    a.finish()
    await pa
    await vi.waitFor(() => expect(b.started).toBe(true))
    b.finish()
    await pb
    expect(order).toEqual(["a", "b"])
  })

  it("a foreground decode goes before queued background ones", async () => {
    const { enqueueDecode } = await load()
    const running = controlled()
    const background = controlled()
    const foreground = controlled()
    const p0 = enqueueDecode(running.job)
    const p1 = enqueueDecode(background.job, { priority: { level: 1 } })
    const p2 = enqueueDecode(foreground.job)
    running.finish()
    await p0
    await vi.waitFor(() => expect(foreground.started).toBe(true))
    expect(background.started).toBe(false)
    foreground.finish()
    await p2
    await vi.waitFor(() => expect(background.started).toBe(true))
    background.finish()
    await p1
  })

  it("stops a running background decode when a foreground one arrives, and runs the foreground next", async () => {
    const { enqueueDecode } = await load()
    const background = controlled()
    const foreground = controlled()
    const pb = enqueueDecode(background.job, { priority: { level: 1 } })
    const rejected = expect(pb).rejects.toMatchObject({ name: "AbortError" })
    await Promise.resolve()
    expect(background.started).toBe(true)
    const pf = enqueueDecode(foreground.job)
    await rejected
    await vi.waitFor(() => expect(foreground.started).toBe(true))
    foreground.finish()
    expect(await pf).toBe("done")
  })

  it("a running background decode is not stopped by more background work", async () => {
    const { enqueueDecode } = await load()
    const first = controlled()
    const second = controlled()
    const p1 = enqueueDecode(first.job, { priority: { level: 1 } })
    void enqueueDecode(second.job, { priority: { level: 1 } })
    await Promise.resolve()
    first.finish()
    expect(await p1).toBe("done")
  })

  it("promoting a queued background decode puts it ahead of other background work", async () => {
    const { enqueueDecode, decodePriorityChanged } = await load()
    const running = controlled()
    const other = controlled()
    const promoted = controlled()
    const priority = { level: 1 }
    const p0 = enqueueDecode(running.job)
    void enqueueDecode(other.job, { priority: { level: 1 } })
    void enqueueDecode(promoted.job, { priority })
    priority.level = 0
    decodePriorityChanged()
    running.finish()
    await p0
    await vi.waitFor(() => expect(promoted.started).toBe(true))
    expect(other.started).toBe(false)
  })

  it("drops a queued decode whose caller walked away, and stops it once running", async () => {
    const { enqueueDecode } = await load()
    const running = controlled()
    const queued = controlled()
    const p0 = enqueueDecode(running.job)
    const gone = new AbortController()
    const p1 = enqueueDecode(queued.job, { signal: gone.signal })
    gone.abort()
    running.finish()
    await p0
    await expect(p1).rejects.toMatchObject({ name: "AbortError" })
    expect(queued.started).toBe(false)

    const live = controlled()
    const leaving = new AbortController()
    const p2 = enqueueDecode(live.job, { signal: leaving.signal })
    await Promise.resolve()
    leaving.abort()
    await expect(p2).rejects.toMatchObject({ name: "AbortError" })
  })
})
