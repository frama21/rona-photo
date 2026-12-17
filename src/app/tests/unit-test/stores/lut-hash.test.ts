/** A LUT re-imported under the same name with other content re-signs every photo that uses it (thumbnails follow). */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"

await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { writeAsset: vi.fn(async () => undefined), readAsset: vi.fn(async () => null) }
}))

import { useAppStore } from "@/app/stores"
import { createDefaultEditSettings, hydrateEditSettings } from "@/core/entities/edit-settings"
import { renderSignature } from "@/core/entities/image-record"
import { importLutFile, lutHashOf } from "@/shared/services/processing"

/**
 * A tiny 2×2×2 cube LUT whose first colour is `first`.
 * @param first - The first output colour component.
 * @returns The .cube text.
 */
const cube = (first: string) =>
  ["LUT_3D_SIZE 2", `${first} 0 0`, "1 0 0", "0 1 0", "1 1 0", "0 0 1", "1 0 1", "0 1 1", "1 1 1"].join("\n")
const file = (text: string) => new File([text], "look.cube")

/**
 * A photo that uses `look.cube` (and one that does not).
 * @returns The two records.
 */
function seed() {
  const withLut = createDefaultEditSettings()
  withLut.lut = { ...withLut.lut, enabled: true, fileName: "look.cube" }
  useAppStore.setState(useAppStore.getInitialState(), true)
  useAppStore.getState().catalog.setProject({
    id: "p",
    name: "P",
    mode: "directory",
    images: [
      { id: "a", fileName: "a.CR2", isRaw: true, processVersion: 2, editSettings: withLut, masks: [] },
      {
        id: "b",
        fileName: "b.CR2",
        isRaw: true,
        processVersion: 2,
        editSettings: createDefaultEditSettings(),
        masks: []
      }
    ]
  } as never)
}

describe("LUT content hash", () => {
  beforeEach(seed)

  it("stamps the photos using the LUT, and re-signs them only when the content changes", async () => {
    await importLutFile(file(cube("0")))
    const first = useAppStore.getState().catalog.images
    expect(first[0].editSettings.lut.hash).toBe(lutHashOf("look.cube"))
    expect(first[1].editSettings.lut.hash).toBeUndefined()
    const [sigA, sigB] = first.map(renderSignature)

    await importLutFile(file(cube("0"))) // same bytes
    const same = useAppStore.getState().catalog.images
    expect(renderSignature(same[0])).toBe(sigA)

    await importLutFile(file(cube("0.5"))) // same name, other content
    const changed = useAppStore.getState().catalog.images
    expect(renderSignature(changed[0])).not.toBe(sigA)
    expect(renderSignature(changed[1])).toBe(sigB)
  })

  it("survives hydration, and a photo without it stays without it", () => {
    const settings = createDefaultEditSettings()
    settings.lut = { ...settings.lut, enabled: true, fileName: "look.cube", hash: "abc123" }
    expect(hydrateEditSettings(JSON.parse(JSON.stringify(settings))).lut.hash).toBe("abc123")
    expect(hydrateEditSettings(JSON.parse(JSON.stringify(createDefaultEditSettings()))).lut.hash).toBeUndefined()
    expect(JSON.stringify(createDefaultEditSettings())).not.toContain("hash")
  })
})
