/** Folder scan: dot-entries (the project DB and its backup) are never imported as photos (FR-CAT-001). */
import { describe, it, expect, vi } from "vitest"
import { fileExtension, scanDirectory } from "@/core/storage/helpers/filesystem-api.helpers"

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
      fileHandle(".rona-db.json"),
      fileHandle(".hidden.jpg"),
      { kind: "directory", name: ".rona-db.v1.bak" },
      fileHandle("a.JPG"),
      fileHandle("b.cr2"),
      fileHandle("notes.txt")
    ])
    const found = await scanDirectory(dir, true)
    expect(found.map(f => f.file.name).sort()).toEqual(["a.JPG", "b.cr2"])
  })

  it("yields to the event loop every 200 entries and returns the same files", async () => {
    const yielded = vi.fn(async () => {})
    vi.stubGlobal("scheduler", { yield: yielded })
    const dir = dirHandle(Array.from({ length: 450 }, (_, i) => fileHandle(`p${i}.jpg`)))
    const found = await scanDirectory(dir, true)
    vi.unstubAllGlobals()
    expect(found).toHaveLength(450)
    expect(yielded).toHaveBeenCalledTimes(2)
  })
})
