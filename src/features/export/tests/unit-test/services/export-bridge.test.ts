/** Export for the MCP bridge: where the files land, what would be replaced, and that no picker is involved. */
import { beforeEach, describe, expect, it, mock, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetModules } from "@/test/modules"
import { resetStore } from "../../../../../test/store-test-utils"
import { useAppStore } from "@/app/stores"
import type { McpExportParams } from "@/core/entities/mcp-bridge"

/** A folder tree in memory: names of files, and folders by name. */
class Dir {
  files = new Set<string>()
  dirs = new Map<string, Dir>()
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    let d = this.dirs.get(name)
    if (!d && o?.create) this.dirs.set(name, (d = new Dir()))
    if (!d) throw new DOMException("no", "NotFoundError")
    return d
  }
  async getFileHandle(name: string) {
    if (!this.files.has(name)) throw new DOMException("no", "NotFoundError")
    return { getFile: async () => new File(["x"], name) }
  }
}
const root = new Dir()
const exportImages = vi.fn()

const catalog = await import("@/shared/services/catalog")
await mockModule("@/shared/services/catalog", () => ({ getProjectDirHandle: () => root }))
await mockModule("@/features/export/services/export.service", () => {
  return {
    buildFileName: (template: string, image: { fileName: string }, _n: number, format: string) =>
      `${template.replace("{OriginalName}", image.fileName.replace(/\.[^.]+$/, ""))}.${format === "jpeg" ? "jpg" : format}`,
    exportImages: (...a: unknown[]) => exportImages(...a)
  }
})

import { planBridgeExport, runBridgeExport } from "../../../services"

const params = (over: Partial<McpExportParams> = {}): McpExportParams => ({
  photos: [],
  dryRun: false,
  format: "jpeg",
  target: "next_to_original",
  allowOverwrite: false,
  ...over
})

beforeEach(() => {
  resetStore(["a"])
  useAppStore.setState(s => {
    s.catalog.images[0].relativePath = "Venue/a.jpg"
    s.catalog.images[0].fileName = "a.jpg"
  })
  root.files.clear()
  root.dirs.clear()
  exportImages.mockReset()
})
const images = () => useAppStore.getState().catalog.images

describe("planBridgeExport", () => {
  it("names the file beside the original with -edit, so the original is never the default target", async () => {
    const plan = await planBridgeExport(images(), params())
    expect(plan.files).toEqual([{ imageId: "a", path: "Venue/a-edit.jpg", exists: false }])
  })

  it("marks a file that is already there", async () => {
    const venue = await root.getDirectoryHandle("Venue", { create: true })
    venue.files.add("a-edit.jpg")
    expect((await planBridgeExport(images(), params())).files[0].exists).toBe(true)
  })

  it("a folder target keeps the original name, and takes a number where the original itself lies", async () => {
    const plan = await planBridgeExport(images(), params({ target: "folder", folder: "exports/web" }))
    expect(plan.files[0].path).toBe("exports/web/a.jpg")
    const venue = await root.getDirectoryHandle("Venue", { create: true })
    venue.files.add("a.jpg")
    expect(
      (await planBridgeExport(images(), params({ target: "folder", folder: "Venue" }))).files[0]
    ).toMatchObject({
      path: "Venue/a-1.jpg",
      exists: false
    })
  })

  it("needs a project bound to a folder", async () => {
    resetModules()
    mock.module("@/shared/services/catalog", () => ({ ...catalog, getProjectDirHandle: () => null }))
    const fresh = await import("../../../services/export-bridge.service")
    await expect(fresh.planBridgeExport(images(), params())).rejects.toHaveProperty("code", "INVALID")
    mock.module("@/shared/services/catalog", () => catalog)
  })
})

describe("runBridgeExport", () => {
  it("exports beside the originals with the engine's own pipeline and no picker", async () => {
    const written = [{ imageId: "a", path: "Venue/a-edit.jpg", inProject: "Venue/a-edit.jpg" }]
    exportImages.mockResolvedValue({ exported: 1, failed: [], cancelled: false, written })
    const r = await runBridgeExport(images(), params({ quality: 70, longEdge: 2048, format: "jpeg" }))
    expect(r).toEqual({ exported: 1, failed: [], cancelled: false, files: ["Venue/a-edit.jpg"] })
    const [, settings, destination] = exportImages.mock.calls[0]
    expect(destination).toEqual({ kind: "source" })
    expect(settings).toMatchObject({
      format: "jpeg",
      quality: 70,
      resizeMode: "long-edge",
      resizeValue: 2048,
      namingTemplate: "{OriginalName}-edit",
      includeLocation: false
    })
  })

  it("creates the folder inside the project and exports there", async () => {
    exportImages.mockResolvedValue({ exported: 1, failed: [], cancelled: false, written: [] })
    await runBridgeExport(images(), params({ target: "folder", folder: "exports/web" }))
    const dest = exportImages.mock.calls[0][2]
    expect(dest.kind).toBe("folder")
    expect(dest.directory).toBe(await (await root.getDirectoryHandle("exports")).getDirectoryHandle("web"))
  })

  it("reports a failed photo by path and leaves it out of the files", async () => {
    exportImages.mockResolvedValue({
      exported: 0,
      failed: [{ fileName: "a-edit.jpg", reason: "write", imageId: "a", sequence: 1 }],
      cancelled: false,
      written: []
    })
    expect(await runBridgeExport(images(), params())).toMatchObject({
      exported: 0,
      failed: [{ path: "Venue/a-edit.jpg", reason: "write" }],
      files: []
    })
  })
})
