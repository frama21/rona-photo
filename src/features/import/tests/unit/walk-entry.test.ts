/** Drag-and-drop folder traversal caps (SRS-NFR-018): stop instead of hanging on a pathological drop. */
import { describe, it, expect } from "vitest"
import { walkEntry } from "@/shared/services/dropped-files.service"
import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"

function fileEntry(name: string): FileSystemEntry {
  return {
    isFile: true,
    isDirectory: false,
    name,
    file: (resolve: (f: File) => void) => resolve(new File(["x"], name))
  } as unknown as FileSystemEntry
}

function dirEntry(name: string, children: FileSystemEntry[]): FileSystemEntry {
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => {
      let served = false
      return {
        readEntries: (cb: (batch: FileSystemEntry[]) => void) => {
          const batch = served ? [] : children
          served = true
          queueMicrotask(() => cb(batch))
        }
      }
    }
  } as unknown as FileSystemEntry
}

describe("walkEntry", () => {
  it("collects importable files from nested folders within the depth limit", async () => {
    const tree = dirEntry("root", [fileEntry("a.jpg"), dirEntry("sub", [fileEntry("b.jpg")])])
    const out: ScannedFile[] = []
    await walkEntry(tree, "", true, out)
    expect(out.map(f => f.file.name).sort()).toEqual(["a.jpg", "b.jpg"])
  })

  it("stops instead of hanging on a folder nested past the depth cap", async () => {
    let tree = fileEntry("leaf.jpg")
    for (let i = 0; i < 40; i++) tree = dirEntry(`d${i}`, [tree])
    await expect(walkEntry(tree, "", true, [])).rejects.toThrow(/nested too deeply/)
  })

  it("stops once the entry count cap is reached", async () => {
    const many = Array.from({ length: 5 }, (_, i) => fileEntry(`f${i}.jpg`))
    const out: ScannedFile[] = new Array(50_000).fill({ file: new File([""], "x.jpg"), relativePath: "x.jpg" })
    await expect(walkEntry(dirEntry("root", many), "", true, out)).rejects.toThrow(/[Tt]oo many/)
  })
})
