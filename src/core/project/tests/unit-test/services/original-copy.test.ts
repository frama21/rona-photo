/** A folder project's originals: copied in under a free name, never over a file, never twice. */
import { describe, it, expect, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import { createFolderOriginals } from "../../../services/original-copy.service"
import { importInOrder } from "../../../services/import-run.service"
import type { ImportRun } from "../../../types/import.types"
import type { ScannedFile } from "@/core/storage/types"
import { FakeDir } from "../../../../../test/fake-dir"
import { makeImageRecord } from "../../../../../test/factories"

await mockModule("@/core/storage/services/storage.service", () => ({
  initStorage: async () => undefined,
  storage: { deleteAssetsFor: async () => undefined }
}))

const file = (name: string, body: string) => new File([body], name)
const scanned = (path: string, body = "new", sidecar?: Record<string, string>): ScannedFile => ({
  file: file(path.split("/").pop()!, body),
  relativePath: path,
  ...(sidecar
    ? { sidecar: Object.fromEntries(Object.entries(sidecar).map(([k, v]) => [k, file(`x.${k}`, v)])) }
    : {})
})
/** Every file of the folder with its text. */
async function tree(dir: FakeDir, prefix = ""): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const name of dir.files.keys()) out[prefix + name] = (await dir.text(name))!
  for (const [name, sub] of dir.dirs) Object.assign(out, await tree(sub, `${prefix}${name}/`))
  return out
}
/** Keeps each file in turn; returns the records' paths. */
async function keep(dir: FakeDir, ...files: ScannedFile[]): Promise<string[]> {
  const originals = createFolderOriginals(dir.handle)
  const paths: string[] = []
  for (const [i, s] of files.entries()) {
    const record = { ...makeImageRecord(String(i)), relativePath: s.relativePath, fileName: s.file.name }
    await originals.keep(record, s)
    expect<string | undefined>(record.fileName).toBe(record.relativePath.split("/").pop())
    paths.push(record.relativePath)
  }
  return paths
}

describe("createFolderOriginals", () => {
  it("numbers a taken name and leaves what is there, a different file of the same name included", async () => {
    const dir = new FakeDir("shoot")
    dir.put("a.jpg", "old")
    ;(await dir.getDirectoryHandle("sub", { create: true })).put("b.jpg", "bbb")
    expect(await keep(dir, scanned("a.jpg"), scanned("b.jpg"))).toEqual(["a-1.jpg", "b.jpg"])
    expect(await tree(dir)).toEqual({ "a.jpg": "old", "a-1.jpg": "new", "b.jpg": "new", "sub/b.jpg": "bbb" })
  })

  it("does not copy a file the folder already holds, in a subfolder or under an earlier number", async () => {
    const dir = new FakeDir("shoot")
    dir.put("a.jpg", "old")
    dir.put("a-1.jpg", "new")
    ;(await dir.getDirectoryHandle("sub", { create: true })).put("b.jpg", "bbb")
    expect(await keep(dir, scanned("a.jpg"), scanned("b.jpg", "bbb"))).toEqual(["a-1.jpg", "sub/b.jpg"])
    expect(dir.log).toEqual([])
  })

  it("takes the folder's word for a handle inside it", async () => {
    const dir = new FakeDir("shoot")
    vi.spyOn(dir, "resolve").mockResolvedValue(["sub", "b.jpg"])
    const picked = { ...scanned("b.jpg"), handle: {} as FileSystemFileHandle }
    expect(await keep(dir, picked)).toEqual(["sub/b.jpg"])
    expect(dir.log).toEqual([])
  })

  it("keeps subfolders, and does not hide a copy behind a leading dot", async () => {
    const dir = new FakeDir("shoot")
    expect(await keep(dir, scanned("day/a.jpg"), scanned(".x/.b.jpg", "bee"))).toEqual(["day/a.jpg", "_x/_b.jpg"])
    expect(await tree(dir)).toEqual({ "day/a.jpg": "new", "_x/_b.jpg": "bee" })
  })

  it("brings the sidecars under the copy's name, and writes over none", async () => {
    const dir = new FakeDir("shoot")
    dir.put("a.xmp", "someone's")
    expect(await keep(dir, scanned("a.jpg", "new", { xmp: "mine", rona: "r" }))).toEqual(["a-1.jpg"])
    expect(await tree(dir)).toEqual({
      "a.xmp": "someone's",
      "a-1.jpg": "new",
      "a-1.xmp": "mine",
      "a-1.rona.json": "r"
    })
  })

  it("keeps a raw+JPEG pair on one name", async () => {
    const dir = new FakeDir("shoot")
    const paths = await keep(dir, scanned("a.cr3", "raw", { xmp: "x" }), scanned("a.jpg", "jpg"))
    expect(paths).toEqual(["a.cr3", "a.jpg"])
  })

  it("leaves nothing of a photo whose sidecar cannot be written", async () => {
    const dir = new FakeDir("shoot")
    dir.hooks.beforeClose = name => {
      if (name.endsWith(".xmp")) throw new DOMException("disk full", "QuotaExceededError")
    }
    await expect(keep(dir, scanned("a.jpg", "new", { xmp: "x" }))).rejects.toThrow("disk full")
    expect(await tree(dir)).toEqual({})
  })

  it("does not treat a file it cannot read as a free name", async () => {
    const dir = new FakeDir("shoot")
    vi.spyOn(dir, "getFileHandle").mockRejectedValue(new DOMException("no", "NotAllowedError"))
    await expect(keep(dir, scanned("a.jpg"))).rejects.toThrow("no")
    expect(dir.log).toEqual([])
  })

  it("leaves no empty file when the folder cannot be written to, and can take a whole photo back", async () => {
    const dir = new FakeDir("shoot")
    const real = dir.getFileHandle.bind(dir)
    dir.getFileHandle = async (name, o) => {
      const made = await real(name, o)
      if (!o?.create) return made
      return { ...made, createWritable: () => Promise.reject(new DOMException("read only", "NotAllowedError")) }
    }
    await expect(keep(dir, scanned("a.jpg"))).rejects.toThrow("read only")
    expect(await tree(dir)).toEqual({})
    dir.getFileHandle = real
    const originals = createFolderOriginals(dir.handle)
    const record = makeImageRecord("1")
    await originals.keep(record, scanned("a.jpg", "new", { xmp: "x" }))
    await dir.removeEntry("a.xmp") // taken away by someone else: undo still removes the rest
    await originals.undo(record)
    await originals.undo(record)
    expect(await tree(dir)).toEqual({})
  })

  it("copies nothing for a skipped duplicate, and takes a copy back when the project is left", async () => {
    const dir = new FakeDir("shoot")
    /** Imports two look-alike files; `add` says whether the project is still open. */
    const run = (add: ImportRun["add"], ...names: string[]) =>
      importInOrder(
        names.map(n => scanned(n, n)),
        {
          projectId: "p1",
          signal: new AbortController().signal,
          knownHashes: new Set(),
          skipDuplicates: true,
          concurrency: 1,
          originals: createFolderOriginals(dir.handle),
          process: async s => ({
            ...makeImageRecord(s.file.name),
            relativePath: s.relativePath,
            phash: "f".repeat(16)
          }),
          add,
          onProgress: () => undefined
        }
      )
    expect((await run(() => true, "a.jpg", "b.jpg")).summary.skippedDuplicates).toBe(1)
    await run(() => false, "c.jpg")
    await waitUntil(async () => expect(await tree(dir)).toEqual({ "a.jpg": "a.jpg" }))
    expect(dir.log).toEqual(["a.jpg", "c.jpg"])
  })
})
