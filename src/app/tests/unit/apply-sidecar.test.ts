import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { createDefaultEditSettings } from "@/shared/entities/edit-settings"
import type { ImageRecord } from "@/shared/entities/image-record"
import { applySidecar } from "@/shared/services/catalog/services/import-images.service"

const xmp = new File([readFileSync("tests/fixtures/xmp/lr-classic-basic.xmp", "utf8")], "a.xmp")

function record(): ImageRecord {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    fileName: "a.jpg",
    rating: 0,
    colorLabel: "none",
    flag: "none",
    keywords: [],
    metadata: {},
    editSettings: createDefaultEditSettings(),
    masks: [],
    snapshots: [],
    history: [],
    historyIndex: -1,
    processed: false
  } as unknown as ImageRecord
}

describe("sidecar at import (SRS-FTR-003/004, TC-129)", () => {
  it("applies a Lightroom .xmp with one history entry 'Imported from XMP' and marks the photo edited", async () => {
    const r = record()
    await applySidecar(r, { xmp })
    expect(r.editSettings.exposure).toBeCloseTo(0.85)
    expect(r.rating).toBe(4)
    expect(r.colorLabel).toBe("blue")
    expect(r.processed).toBe(true)
    expect(r.history).toHaveLength(1)
    expect(r.history[0].label).toBe("Imported from XMP")
    expect(r.history[0].settings.exposure).toBeCloseTo(0.85)
    expect(r.historyIndex).toBe(0)
    expect(r.xmpExtra).toHaveProperty("Texture") // unknown keys kept for re-emit
  })

  it("a LUMEN sidecar wins over the XMP, and the XMP is then not used", async () => {
    const lumen = new File(
      [JSON.stringify({ app: "LUMEN", rating: 2, editSettings: { exposure: -1 } })],
      "a.lumen.json"
    )
    const r = record()
    await applySidecar(r, { lumen, xmp })
    expect(r.editSettings.exposure).toBe(-1)
    expect(r.rating).toBe(2)
    expect(r.history).toHaveLength(0) // the "Imported from XMP" entry belongs to the XMP path only
  })

  it("falls back to the XMP when the LUMEN sidecar is corrupt, and ignores a malformed XMP", async () => {
    const corrupt = new File(["{not json"], "a.lumen.json")
    const r = record()
    await applySidecar(r, { lumen: corrupt, xmp })
    expect(r.editSettings.exposure).toBeCloseTo(0.85)
    const bad = record()
    await applySidecar(bad, { xmp: new File(["<<<garbage"], "b.xmp") })
    expect(bad.history).toHaveLength(0)
    expect(bad.processed).toBe(false)
  })

  it("clamps a hostile value from the sidecar (trust boundary)", async () => {
    const hostile = new File([readFileSync("tests/fixtures/xmp/hostile.xmp", "utf8")], "h.xmp")
    const r = record()
    await applySidecar(r, { xmp: hostile })
    expect(r.editSettings.highlights).toBe(-100)
    expect(r.editSettings.temp).toBe(2000)
    expect(r.rating).toBe(5)
  })

  it("ignores an oversized .xmp or .lumen.json instead of parsing it (SRS-NFR-018)", async () => {
    const hugeXmp = new File([new Uint8Array(2 * 1024 * 1024)], "big.xmp")
    const r = record()
    await applySidecar(r, { xmp: hugeXmp })
    expect(r.processed).toBe(false)

    const hugeLumen = new File([JSON.stringify({ app: "LUMEN" }) + " ".repeat(6 * 1024 * 1024)], "big.lumen.json")
    const r2 = record()
    await applySidecar(r2, { lumen: hugeLumen, xmp })
    // falls back to the XMP, same as any other corrupt/rejected LUMEN sidecar
    expect(r2.editSettings.exposure).toBeCloseTo(0.85)
  })
})
