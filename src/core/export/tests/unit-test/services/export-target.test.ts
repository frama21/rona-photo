import { describe, expect, it } from "bun:test"
import { openExportSite, placeExport, resolveTarget } from "../../../services/export-target.service"
import { FakeDir } from "../../../../../test/fake-dir"
import { makeImageRecord } from "../../../../../test/factories"

describe("export targets", () => {
  // macOS and Windows open `Foto.JPG` when asked for `foto.jpg`; the folder here is keyed by the export's spelling.
  it("does not overwrite an original that the file system finds under another letter case", async () => {
    const project = new FakeDir()
    project.put("foto.jpg", "pixels")
    const stored = project.files.get("foto.jpg")!
    project.files.set("Foto.JPG", stored)
    const photo = makeImageRecord("a", { fileName: "Foto.JPG", relativePath: "Foto.JPG", fileSize: 1 })
    const site = await openExportSite({ kind: "folder", directory: project.handle }, project.handle, [photo])
    expect((await placeExport(site, "foto.jpg")).path).toBe("foto-1.jpg")
  })

  it("replaces an older export that only shares the name's spelling", async () => {
    const project = new FakeDir()
    project.put("Foto.JPG", "original")
    project.put("foto.jpg", "an older export")
    const photo = makeImageRecord("a", { fileName: "Foto.JPG", relativePath: "Foto.JPG", fileSize: 1 })
    const site = await openExportSite({ kind: "folder", directory: project.handle }, project.handle, [photo])
    expect(await placeExport(site, "foto.jpg")).toMatchObject({ path: "foto.jpg", exists: true })
  })

  it("reports a write error when the destination refuses the file", async () => {
    const dir = new FakeDir()
    dir.getFileHandle = async () => {
      throw new DOMException("no", "NotAllowedError")
    }
    const site = await openExportSite({ kind: "folder", directory: dir.handle }, null, [])
    await expect(resolveTarget(site, "a.jpg", makeImageRecord("a"))).rejects.toMatchObject({
      code: "write",
      cause: expect.objectContaining({ name: "NotAllowedError" })
    })
  })
})
