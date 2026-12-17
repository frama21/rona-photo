/** Importing into a folder project: an original from outside the folder is copied into it, so reopening finds it. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { FakeDir } from "../../../test/fake-dir"

await mockModule("@/core/storage/services/storage.service", () => ({
  initStorage: async () => undefined,
  storage: {
    writeAsset: async () => undefined,
    deleteAssetsFor: async () => undefined,
    releaseUrls: vi.fn(),
    kv: { get: async () => [], set: async () => undefined }
  }
}))
await mockModule("@/core/codecs/decode/services/decode-image.service", () => ({
  isRawFile: () => false,
  UnsupportedFormatError: class extends Error {},
  decodeImageFile: async () => ({ bitmap: { close() {} }, width: 8, height: 8 })
}))
await mockModule("@/core/codecs/decode/helpers/thumbnail-generator.helpers", () => ({
  generateThumbnails: async () => []
}))
await mockModule("@/core/codecs/decode/helpers/phash.helpers", () => ({ computePHash: () => "0000000000000000" }))
await mockModule("@/core/codecs/exif/helpers/extract-exif.helpers", () => ({ extractExif: async () => ({}) }))
await mockModule("@/shared/services/catalog/services/project.service", () => ({
  refreshRecentCount: async () => undefined,
  onProjectSwitch: () => undefined
}))

import { useAppStore } from "@/app/stores"
import { importFiles } from "@/shared/services/catalog"
import { dirHandles } from "@/shared/services/catalog/services/project-registry.service"

const outside = (name: string, body = "outside") => ({
  relativePath: name,
  file: new File([body], name, { type: "image/jpeg" })
})
const images = () => useAppStore.getState().catalog.images
let folder: FakeDir

/** Opens a folder project on `folder`. */
function openFolderProject(readOnly = false) {
  useAppStore.getState().catalog.setProject({
    id: "p1",
    name: "P",
    mode: "directory",
    settings: { mode: "directory", previewResolution: 1920, writeSidecars: false },
    createdAt: "",
    images: [],
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: [],
    readOnly
  } as never)
}

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  folder = new FakeDir("shoot")
  dirHandles.clear()
  dirHandles.set("p1", folder.handle)
  openFolderProject()
})

describe("import into a folder project", () => {
  it("copies an original from outside into the folder and records the copy", async () => {
    folder.put("a.jpg", "mine")
    const summary = await importFiles([outside("a.jpg")])
    expect(summary.errors).toEqual([])
    expect([await folder.text("a.jpg"), await folder.text("a-1.jpg")]).toEqual(["mine", "outside"])
    expect(images().map(i => [i.relativePath, i.fileName])).toEqual([["a-1.jpg", "a-1.jpg"]])
  })

  it("reports a copy that fails, records no photo and leaves no file", async () => {
    folder.hooks.beforeClose = () => {
      throw new DOMException("disk full", "QuotaExceededError")
    }
    const summary = await importFiles([outside("a.jpg")])
    expect([summary.imported, summary.importedIds, summary.errors]).toEqual([
      0,
      [],
      [{ file: "a.jpg", message: "disk full" }]
    ])
    expect([images(), [...folder.files.keys()]]).toEqual([[], []])
  })

  it.each([
    ["cannot be reached", () => dirHandles.clear()],
    ["is read-only", () => openFolderProject(true)]
  ])("records nothing when the folder %s", async (_, arrange) => {
    arrange()
    const summary = await importFiles([outside("a.jpg")])
    expect([summary.errors.length, images(), [...folder.files.keys()]]).toEqual([1, [], []])
  })
})
