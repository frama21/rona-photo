import { describe, it, expect } from "bun:test"
import {
  atomicWriteJSONInDirectory,
  readJSONFromDirectory,
  readJSONFromDirectoryStatus
} from "../../../helpers/folder-json.helpers"
import { FakeDir } from "../../../../../test/fake-dir"

/**
 * Minimal in-memory stand-in for a File System Access directory handle, covering
 * exactly the flat-file operations the DB helpers use (getFileHandle +
 * createWritable/getFile). No real browser API in the test environment.
 */
function mockDir(): FileSystemDirectoryHandle & { _files: Map<string, string> } {
  const files = new Map<string, string>()
  const handle = {
    async getFileHandle(name: string, opts?: { create?: boolean }) {
      if (!files.has(name)) {
        if (!opts?.create) throw new DOMException("not found", "NotFoundError")
        files.set(name, "")
      }
      return {
        async getFile() {
          return { text: async () => files.get(name) ?? "" } as unknown as File
        },
        async createWritable() {
          return {
            async write(data: string) {
              files.set(name, typeof data === "string" ? data : String(data))
            },
            async close() {}
          }
        }
      }
    },
    _files: files
  }
  return handle as unknown as FileSystemDirectoryHandle & { _files: Map<string, string> }
}

const FILE = ".rona-db.json"

describe("directory-mode project DB", () => {
  it("round-trips a write and read in the folder", async () => {
    const dir = mockDir()
    await atomicWriteJSONInDirectory(dir, FILE, { id: "p1", images: [1, 2, 3] })
    const back = await readJSONFromDirectory<{ id: string; images: number[] }>(dir, FILE)
    expect(back).toEqual({ id: "p1", images: [1, 2, 3] })
  })

  it("keeps a .bak of the previous contents on overwrite", async () => {
    const dir = mockDir()
    await atomicWriteJSONInDirectory(dir, FILE, { v: 1 })
    await atomicWriteJSONInDirectory(dir, FILE, { v: 2 })
    expect(JSON.parse(dir._files.get(FILE)!)).toEqual({ v: 2 })
    expect(JSON.parse(dir._files.get(`${FILE}.bak`)!)).toEqual({ v: 1 })
  })

  it("recovers from .bak when the main file is corrupted", async () => {
    const dir = mockDir()
    await atomicWriteJSONInDirectory(dir, FILE, { good: true })
    await atomicWriteJSONInDirectory(dir, FILE, { good: "still" })
    // Corrupt the main file; .bak still holds the prior good copy.
    dir._files.set(FILE, "{ this is not json")
    const back = await readJSONFromDirectory<{ good: unknown }>(dir, FILE)
    expect(back).toEqual({ good: true })
  })

  it("returns null when neither file exists", async () => {
    expect(await readJSONFromDirectory(mockDir(), FILE)).toBeNull()
  })
})

describe("directory-mode project DB read status and backup safety", () => {
  it("tells missing, ok (main or bak) and corrupt apart", async () => {
    const dir = mockDir()
    expect(await readJSONFromDirectoryStatus(dir, FILE)).toEqual({ status: "missing" })
    dir._files.set(FILE, "{ truncated")
    expect(await readJSONFromDirectoryStatus(dir, FILE)).toEqual({ status: "corrupt" })
    dir._files.set(`${FILE}.bak`, JSON.stringify({ id: "b", images: [1] }))
    expect(await readJSONFromDirectoryStatus(dir, FILE)).toEqual({
      status: "ok",
      data: { id: "b", images: [1] },
      source: "bak"
    })
    dir._files.set(FILE, "")
    dir._files.delete(`${FILE}.bak`)
    expect(await readJSONFromDirectoryStatus(dir, FILE)).toEqual({ status: "corrupt" })
  })

  it("never rotates an empty database over a populated .bak", async () => {
    const dir = mockDir()
    await atomicWriteJSONInDirectory(dir, FILE, { id: "p", images: [1, 2, 3] })
    await atomicWriteJSONInDirectory(dir, FILE, { id: "p", images: [] }) // .bak = the 3-image copy
    await atomicWriteJSONInDirectory(dir, FILE, { id: "p", images: [] }) // must not replace .bak with the empty one
    expect(JSON.parse(dir._files.get(`${FILE}.bak`)!).images).toEqual([1, 2, 3])
  })
})

describe("directory-mode project DB when the folder fails", () => {
  const fake = () => new FakeDir("shoot")

  it("throws when the main file cannot be written, and the old one stays", async () => {
    const dir = fake()
    await atomicWriteJSONInDirectory(dir.handle, FILE, { v: 1 })
    dir.hooks.beforeClose = name => {
      if (name === FILE) throw new DOMException("disk full", "QuotaExceededError")
    }
    await expect(atomicWriteJSONInDirectory(dir.handle, FILE, { v: 2 })).rejects.toThrow(
      "Failed to write project database to folder"
    )
    expect(await dir.text(FILE)).toBe('{"v":1}')
  })

  it("treats a file it cannot read as not there", async () => {
    const dir = {
      getFileHandle: async () => ({ getFile: async () => ({ text: () => Promise.reject(new Error("io")) }) })
    } as unknown as FileSystemDirectoryHandle
    expect(await readJSONFromDirectoryStatus(dir, FILE)).toEqual({ status: "missing" })
  })

  it("does not let an unreadable main file replace a populated backup", async () => {
    const dir = fake()
    dir.put(FILE, "{cut")
    dir.put(`${FILE}.bak`, JSON.stringify({ images: [1] }))
    expect(await atomicWriteJSONInDirectory(dir.handle, FILE, { images: [2] })).toBe(true)
    expect(await dir.text(`${FILE}.bak`)).toBe('{"images":[1]}')
    expect(await dir.text(FILE)).toBe('{"images":[2]}')
  })
})
