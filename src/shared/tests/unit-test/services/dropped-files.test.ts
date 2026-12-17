import { describe, expect, it } from "bun:test"
import { collectDropped, droppedEntries, droppedHandles } from "@/shared/services"
import type { ScannedFile } from "@/core/storage/types"

type Item = Partial<DataTransferItem> & {
  kind: string
  getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>
}

/** A drop's item list; `Array.from` is all the code needs from it. */
const list = (...items: Item[]) => items as unknown as DataTransferItemList

describe("droppedEntries", () => {
  it("takes the directory entry, else the file, of every file item and skips the rest", () => {
    const dir = { isDirectory: true, name: "shoot" } as FileSystemEntry
    const file = new File(["x"], "a.jpg")
    const entries = droppedEntries(
      list(
        { kind: "file", webkitGetAsEntry: () => dir, getAsFile: () => null },
        { kind: "file", webkitGetAsEntry: () => null, getAsFile: () => file },
        { kind: "file", getAsFile: () => file }, // a browser without webkitGetAsEntry
        { kind: "string", getAsFile: () => null },
        { kind: "file", webkitGetAsEntry: () => null, getAsFile: () => null } // nothing readable
      )
    )
    expect(entries).toEqual([dir, file, file])
  })
})

describe("droppedHandles", () => {
  it("resolves the handle of each file item, null where the browser has none or the lookup fails", async () => {
    const handle = { kind: "directory", name: "shoot" } as FileSystemHandle
    const promises = droppedHandles(
      list(
        { kind: "file", getAsFileSystemHandle: async () => handle },
        { kind: "string" },
        { kind: "file" },
        { kind: "file", getAsFileSystemHandle: () => Promise.reject(new Error("stale")) }
      )
    )
    expect(promises).toHaveLength(3)
    expect(await Promise.all(promises)).toEqual([handle, null, null])
  })
})

describe("collectDropped", () => {
  it("keeps importable files and sidecars from loose files and walks dropped folders", async () => {
    const photo = new File(["x"], "a.jpg")
    const sidecar = new File(["x"], "a.xmp")
    const other = new File(["x"], "notes.txt")
    const inner = new File(["x"], "b.jpg")
    const folder = {
      isFile: false,
      isDirectory: true,
      name: "shoot",
      createReader: () => {
        let served = false
        return {
          readEntries: (cb: (batch: FileSystemEntry[]) => void) => {
            const batch = served
              ? []
              : [{ isFile: true, isDirectory: false, name: "b.jpg", file: (ok: (f: File) => void) => ok(inner) }]
            served = true
            cb(batch as unknown as FileSystemEntry[])
          }
        }
      }
    } as unknown as FileSystemEntry
    const out: ScannedFile[] = []
    await collectDropped([photo, other, sidecar, folder], true, out)
    expect(out.map(f => f.relativePath)).toEqual(["a.jpg", "a.xmp", "shoot/b.jpg"])
  })
})
