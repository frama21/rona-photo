import { afterEach, describe, expect, it } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import {
  clearExportRunning,
  clearExportTraces,
  finishExportTrace,
  formatExportTraces,
  markExportRunning,
  readUnfinishedExport,
  recentExportTraces,
  recordExportPhase,
  startExportTrace
} from "@/shared/services"
import { MAX_EXPORT_TRACES } from "@/shared/constants"

afterEach(() => {
  unstubAllGlobals()
  clearExportTraces()
  clearExportRunning()
})

describe("export trace recorder", () => {
  it("keeps only the newest traces", () => {
    for (let i = 0; i < MAX_EXPORT_TRACES + 5; i++)
      startExportTrace({ jobId: "j", index: i, megapixels: 1, format: "jpeg" })
    expect(recentExportTraces()).toHaveLength(MAX_EXPORT_TRACES)
    expect(recentExportTraces()[0].index).toBe(MAX_EXPORT_TRACES + 4)
  })

  it("updates the crash marker with the last phase", () => {
    markExportRunning("job-1", 3)
    const trace = startExportTrace({ jobId: "job-1", index: 2, megapixels: 48.8, format: "jpeg" })
    recordExportPhase(trace, { phase: "decode", at: 0, durationMs: 120 })
    expect(readUnfinishedExport()).toEqual({ jobId: "job-1", total: 3, index: 2, lastPhase: "decode" })
    clearExportRunning()
    expect(readUnfinishedExport()).toBeNull()
  })

  it("formats phases without file names", () => {
    const trace = startExportTrace({ jobId: "abcdef123456", index: 1, megapixels: 48.8, format: "jpeg" })
    recordExportPhase(trace, {
      phase: "render-band",
      at: 10,
      durationMs: 5,
      band: { n: 3, of: 48 },
      liveBytes: 150 * 1048576,
      backend: "webgl2",
      tileSize: 512
    })
    finishExportTrace(trace, "failed")
    expect(formatExportTraces(recentExportTraces())).toEqual([
      "  - job abcdef12 #1 jpeg 48.8 MP: failed",
      "      render-band 3/48 +10ms 5ms 150 MB webgl2 tile 512"
    ])
  })
})

describe("blocked session storage", () => {
  const blocked = {
    getItem: () => {
      throw new DOMException("denied", "SecurityError")
    },
    setItem: () => {
      throw new DOMException("denied", "SecurityError")
    },
    removeItem: () => {
      throw new DOMException("denied", "SecurityError")
    }
  }

  it("loses only the after-crash notice: marking and clearing do not throw, and nothing is reported as unfinished", () => {
    stubGlobal("sessionStorage", blocked)
    expect(() => markExportRunning("job-1", 3)).not.toThrow()
    expect(() => clearExportRunning()).not.toThrow()
    expect(readUnfinishedExport()).toBeNull()
  })
})
