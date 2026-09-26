/** Folder scan: dot-entries (the project DB and its backup) are never imported as photos (FR-CAT-001). */
import { describe, it, expect } from "vitest"
import { fileExtension, scanDirectory } from "@/core/storage/helpers/filesystem-api.helper"

function fileHandle(name: string) {
  return { kind: "file", name, getFile: async () => new File(["x"], name) }
}

function dirHandle(entries: Array<ReturnType<typeof fileHandle> | { kind: "directory"; name: string }>) {
  return {
    kind: "directory",
    async *entries() {
      for (const e of entries) yield [e.name, e.kind === "directory" ? dirHandle([]) : e] as const
    }
  } as unknown as FileSystemDirectoryHandle
}

describe("fileExtension", () => {
  it("is the lower-case text after the last dot", () => {
    expect(fileExtension("IMG_01.JPG")).toBe("jpg")
    expect(fileExtension("a.b.cr2")).toBe("cr2")
    expect(fileExtension("README")).toBe("")
  })
})

describe("scanDirectory", () => {
  it("skips dot-entries, so the in-folder DB and its backup are never photos", async () => {
    const dir = dirHandle([
      fileHandle(".lumen-db.json"),
      fileHandle(".hidden.jpg"),
      { kind: "directory", name: ".lumen-db.v1.bak" },
      fileHandle("a.JPG"),
      fileHandle("b.cr2"),
      fileHandle("notes.txt")
    ])
    const found = await scanDirectory(dir, true)
    expect(found.map(f => f.file.name).sort()).toEqual(["a.JPG", "b.cr2"])
  })
})
