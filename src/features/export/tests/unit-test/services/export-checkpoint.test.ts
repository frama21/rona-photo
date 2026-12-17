import { afterEach, describe, expect, it } from "bun:test"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import {
  advanceCheckpoint,
  pendingExportJobId,
  readExportCheckpoint,
  writeExportCheckpoint
} from "@/features/export/services"
import { effectiveExportSettings } from "@/features/export/helpers"
import type { ExportCheckpoint } from "@/features/export/types"
import type { ExportSettings } from "@/core/entities/preset"

const settings = { format: "png", bitDepth: 16, quality: 80 } as ExportSettings
const cp: ExportCheckpoint = {
  jobId: "j",
  remaining: ["a", "b", "c"],
  total: 3,
  settings,
  destinationKind: "share"
}

afterEach(() => {
  unstubAllGlobals()
  writeExportCheckpoint(null)
})

describe("export checkpoint", () => {
  it("resumes from the first unfinished photo, in batch order", () => {
    writeExportCheckpoint(cp)
    let next = advanceCheckpoint(readExportCheckpoint()!, "a")
    writeExportCheckpoint(next)
    expect(readExportCheckpoint()?.remaining).toEqual(["b", "c"])
    // A failed photo is finished too: it is not retried by resume.
    next = advanceCheckpoint(next!, "b")
    expect(next?.remaining).toEqual(["c"])
  })

  it("clears itself when the last photo finishes", () => {
    expect(advanceCheckpoint({ ...cp, remaining: ["c"] }, "c")).toBeNull()
    writeExportCheckpoint(null)
    expect(readExportCheckpoint()).toBeNull()
  })

  it("ignores a corrupt or empty checkpoint", () => {
    sessionStorage.setItem("rona-export-checkpoint", "{nope")
    expect(readExportCheckpoint()).toBeNull()
    writeExportCheckpoint({ ...cp, remaining: [] })
    expect(readExportCheckpoint()).toBeNull()
  })
})

describe("export checkpoint — storage and the pending job", () => {
  it("names the batch a reload interrupted, and none when nothing is pending", () => {
    expect(pendingExportJobId()).toBeNull()
    writeExportCheckpoint(cp)
    expect(pendingExportJobId()).toBe("j")
  })

  it("tolerates blocked storage: nothing is saved and nothing throws", () => {
    stubGetter(globalThis, "sessionStorage", () => {
      throw new DOMException("blocked", "SecurityError")
    })
    expect(() => writeExportCheckpoint(cp)).not.toThrow()
    expect(readExportCheckpoint()).toBeNull()
    expect(pendingExportJobId()).toBeNull()
  })
})

describe("effectiveExportSettings", () => {
  it("maps a PNG/16-bit preset to JPEG 100 8-bit on a limited device without changing the preset", () => {
    const r = effectiveExportSettings(settings, { allowPng: false, maxBitDepth: 8 })
    expect(r).toMatchObject({ mapped: true, settings: { format: "jpeg", quality: 100, bitDepth: 8 } })
    expect(settings.format).toBe("png")
  })

  it("keeps TIFF but drops to 8-bit, and leaves desktops alone", () => {
    const tiff = { ...settings, format: "tiff" } as ExportSettings
    expect(effectiveExportSettings(tiff, { allowPng: false, maxBitDepth: 8 }).settings).toMatchObject({
      format: "tiff",
      bitDepth: 8
    })
    expect(effectiveExportSettings(settings, { allowPng: true, maxBitDepth: 16 })).toEqual({
      settings,
      mapped: false
    })
  })
})
