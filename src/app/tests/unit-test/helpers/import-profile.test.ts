/** Data Saver and a low battery keep the import frugal: one photo at a time, and no device warms RAWs up in the background (ADR-0033). */
import { describe, it, expect, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { importProfile } from "@/shared/services/catalog/helpers/import-profile.helpers"

/**
 * Pretends to be a roomy desktop (16 cores, 16 GB, mouse) so only the hints under test change the profile.
 * @param connection - The `navigator.connection` value, if any.
 */
function desktop(connection?: { saveData: boolean }) {
  stubGlobal("navigator", {
    userAgent: "Mozilla/5.0 (X11; Linux x86_64)",
    platform: "Linux x86_64",
    maxTouchPoints: 0,
    hardwareConcurrency: 16,
    deviceMemory: 16,
    connection
  })
  stubGlobal("matchMedia", () => ({ matches: false }))
}

describe("importProfile", () => {
  afterEach(() => unstubAllGlobals())

  it("works two at a time on a roomy desktop", () => {
    desktop()
    expect(importProfile(false)).toEqual({ concurrency: 2 })
  })

  it("goes frugal on Data Saver", () => {
    desktop({ saveData: true })
    expect(importProfile(false)).toEqual({ concurrency: 1 })
  })

  it("goes frugal on a low battery", () => {
    desktop()
    expect(importProfile(true)).toEqual({ concurrency: 1 })
  })
})
