/** Folder scan: dot-entries (the project DB and its backup) are never imported as photos (FR-CAT-001). */
import { describe, it, expect, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { fileExtension, scanDirectory, supportsFileSystemAccess } from "../../../helpers/filesystem-api.helpers"
import { deleteFileInDirectory, ensureHandlePermission } from "../../../helpers/directory-files.helpers"
import { FakeDir } from "../../../../../test/fake-dir"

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
    stubGlobal("scheduler", { yield: yielded })
    const dir = dirHandle(Array.from({ length: 450 }, (_, i) => fileHandle(`p${i}.jpg`)))
    const found = await scanDirectory(dir, true)
    unstubAllGlobals()
    expect(found).toHaveLength(450)
    expect(yielded).toHaveBeenCalledTimes(2)
  })
})

describe("supportsFileSystemAccess", () => {
  it("is true only when the folder picker exists", () => {
    expect(supportsFileSystemAccess()).toBe(false)
    stubGlobal("showDirectoryPicker", () => undefined)
    expect(supportsFileSystemAccess()).toBe(true)
    unstubAllGlobals()
  })
})

describe("deleteFileInDirectory", () => {
  it("removes a file in a subfolder, and counts one that is already gone as removed", async () => {
    const dir = new FakeDir("shoot")
    const sub = await dir.getDirectoryHandle("sub", { create: true })
    sub.put("a.jpg", "x")
    sub.put("b.jpg", "x")
    expect(await deleteFileInDirectory(dir.handle, "sub/a.jpg")).toBe(true)
    expect([...sub.files.keys()]).toEqual(["b.jpg"])
    expect(await deleteFileInDirectory(dir.handle, "gone/a.jpg")).toBe(true)
  })
})

describe("ensureHandlePermission", () => {
  const handle = (query: string, request?: string) => {
    const requestPermission = request ? vi.fn(async () => request) : undefined
    return {
      requestPermission,
      h: { queryPermission: vi.fn(async () => query), requestPermission } as unknown as FileSystemDirectoryHandle
    }
  }

  it("takes a handle without the permission API, or one already granted, as usable without asking", async () => {
    expect(await ensureHandlePermission({} as FileSystemDirectoryHandle)).toBe(true)
    const granted = handle("granted", "denied")
    expect(await ensureHandlePermission(granted.h)).toBe(true)
    expect(granted.requestPermission).not.toHaveBeenCalled()
  })

  it("only checks when told not to ask, and cannot ask without the request API", async () => {
    const prompt = handle("prompt", "granted")
    expect(await ensureHandlePermission(prompt.h, "read", false)).toBe(false)
    expect(prompt.requestPermission).not.toHaveBeenCalled()
    expect(await ensureHandlePermission(handle("prompt").h)).toBe(false)
  })

  it.each([
    ["granted", true],
    ["denied", false]
  ])("asks for the mode needed and follows the answer %s", async (answer, expected) => {
    const prompt = handle("prompt", answer)
    expect(await ensureHandlePermission(prompt.h, "read")).toBe(expected)
    expect(prompt.requestPermission).toHaveBeenCalledWith({ mode: "read" })
  })
})
