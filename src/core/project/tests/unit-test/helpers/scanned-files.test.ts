/** Picked and dropped files: sidecars join their photo by folder and name, and are never photos themselves. */
import { describe, it, expect } from "bun:test"
import { attachSidecars, toScannedFiles } from "../../../helpers/scanned-files.helpers"

const entry = (relativePath: string) => ({ file: new File(["x"], relativePath.split("/").pop()!), relativePath })

describe("attachSidecars", () => {
  it("pairs by folder and stem, gives a raw+JPEG pair's sidecars to the raw, and drops the sidecar entries", () => {
    const list = [
      "a/IMG_1.jpg",
      "a/IMG_1.CR3",
      "a/img_1.xmp",
      "a/IMG_1.rona.json",
      "b/IMG_1.jpg",
      "b/IMG_2.xmp"
    ].map(entry)
    const found = attachSidecars(list)
    expect(found.map(f => f.relativePath)).toEqual(["a/IMG_1.jpg", "a/IMG_1.CR3", "b/IMG_1.jpg"])
    expect(found[0].sidecar).toBeUndefined()
    expect(found[1].sidecar).toEqual({ xmp: list[2].file, rona: list[3].file })
    expect(found[2].sidecar).toBeUndefined()
  })
})

describe("toScannedFiles", () => {
  it("takes the folder path the browser gives, else the file name", () => {
    const inFolder = Object.defineProperty(new File(["x"], "a.jpg"), "webkitRelativePath", { value: "day/a.jpg" })
    const loose = new File(["x"], "b.jpg")
    const xmp = new File(["x"], "b.xmp")
    const found = toScannedFiles(new Set([inFolder, loose, xmp]))
    expect(found.map(f => f.relativePath)).toEqual(["day/a.jpg", "b.jpg"])
    expect(found[1].sidecar).toEqual({ xmp })
  })
})
