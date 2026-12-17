/** The live histogram lives outside React state: subscribers hear about every real change, and only those. */
import { describe, expect, it, vi } from "bun:test"
import { getHistogram, setHistogram, subscribeHistogram } from "../../../services/histogram-signal.service"
import type { HistogramData } from "@/core/render"

const histogram = () => ({ r: [1] }) as unknown as HistogramData

describe("histogram signal", () => {
  it("publishes a new histogram to every subscriber and keeps the latest", () => {
    const first = vi.fn()
    const second = vi.fn()
    const stopFirst = subscribeHistogram(first)
    const stopSecond = subscribeHistogram(second)
    const data = histogram()
    setHistogram(data)
    expect(getHistogram()).toBe(data)
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
    stopFirst()
    stopSecond()
    setHistogram(null)
  })

  it("stays quiet when the same histogram is published again", () => {
    const data = histogram()
    setHistogram(data)
    const listener = vi.fn()
    const stop = subscribeHistogram(listener)
    setHistogram(data)
    expect(listener).not.toHaveBeenCalled()
    stop()
    setHistogram(null)
  })

  it("stops telling a subscriber that unsubscribed", () => {
    const listener = vi.fn()
    subscribeHistogram(listener)()
    setHistogram(histogram())
    expect(listener).not.toHaveBeenCalled()
    setHistogram(null)
    expect(getHistogram()).toBeNull()
  })
})
