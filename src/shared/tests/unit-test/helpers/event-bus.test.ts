import { describe, it, expect } from "bun:test"
import { emit, on, request } from "@/shared/events"

describe("event bus", () => {
  it("emits to every listener in order, and unsubscribes", () => {
    const seen: string[] = []
    const off1 = on("images-changed", ({ ids }) => void seen.push("a" + ids.join()))
    const off2 = on("images-changed", ({ ids }) => void seen.push("b" + ids.join()))
    emit("images-changed", { ids: ["1"] })
    off1()
    emit("images-changed", { ids: ["2"] })
    off2()
    emit("images-changed", { ids: ["3"] })
    expect(seen).toEqual(["a1", "b1", "b2"])
  })

  it("request stops at the first listener that handles it", () => {
    const calls: string[] = []
    const offA = on("back", () => void calls.push("a"))
    const offB = on("back", () => (calls.push("b"), true))
    const offC = on("back", () => (calls.push("c"), true))
    expect(request("back", undefined)).toBe(true)
    expect(calls).toEqual(["a", "b"])
    offA()
    offB()
    offC()
    expect(request("back", undefined)).toBe(false)
  })
})
