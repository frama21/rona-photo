import { afterEach, describe, expect, it, vi } from "vitest"
import { etaLabel, formatDuration } from "@/features/export/helpers/export-eta.helpers"
import { exportDeviceLimits, readMainThreadHints } from "@/features/export/helpers/export-hints.helpers"

afterEach(() => vi.unstubAllGlobals())

describe("export ETA", () => {
  it("formats durations", () => {
    expect([
      formatDuration(400),
      formatDuration(40_000),
      formatDuration(125_000),
      formatDuration(3_900_000)
    ]).toEqual(["1s", "40s", "2m 5s", "1h 5m"])
  })

  it("estimates from the fraction done, including the current photo's bands", () => {
    expect(etaLabel(1, 4, 0.01, 1000)).toBe("Exporting 1 of 4…")
    expect(etaLabel(2, 4, 1.5, 30_000)).toBe("Exporting 2 of 4 — about 50s left")
    expect(etaLabel(4, 4, 4, 1)).toBe("Exporting 4 of 4…")
  })
})

describe("export device limits", () => {
  it("phones share one by one, 8-bit, no PNG", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    vi.stubGlobal("navigator", { ...navigator, share: () => undefined, maxTouchPoints: 5 })
    expect(readMainThreadHints().coarsePointer).toBe(true)
    expect(exportDeviceLimits()).toEqual({ allowPng: false, maxBitDepth: 8, shareFirst: true })
  })

  it("desktops keep PNG and 16-bit and their destinations", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    vi.stubGlobal("navigator", {
      ...navigator,
      userAgent: "Mozilla/5.0 (Macintosh)",
      maxTouchPoints: 0,
      deviceMemory: 16
    })
    expect(exportDeviceLimits()).toEqual({ allowPng: true, maxBitDepth: 16, shareFirst: false })
  })
})
