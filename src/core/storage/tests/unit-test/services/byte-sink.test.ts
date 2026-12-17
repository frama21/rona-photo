import { describe, expect, it } from "bun:test"
import { cleanupExportScratch } from "../../../services/export-scratch.service"
import { ExportStorageError } from "../../../services/export-storage-error.service"
import { memorySink, opfsFileSink, writableSink } from "../../../services/byte-sink.service"
import { fileHandleInDirectory } from "../../../helpers/directory-files.helpers"
import { EXPORT_OUT_DIR, EXPORT_TMP_DIR } from "../../../constants/export-scratch.constants"

/**
 * An in-memory OPFS file with a sync access handle.
 * @param failWrites - Make writes short (quota).
 * @returns The folder and what it holds.
 */
function fakeDir(failWrites = false) {
  const bytes: number[] = []
  const removed: string[] = []
  let closed = false
  const handle = {
    truncate: () => void (bytes.length = 0),
    write: (b: Uint8Array, { at }: { at: number }) => {
      if (failWrites) return 0
      b.forEach((v, i) => (bytes[at + i] = v))
      return b.byteLength
    },
    flush: () => undefined,
    close: () => void (closed = true)
  }
  const file = {
    createSyncAccessHandle: async () => handle,
    getFile: async () => new File([new Uint8Array(bytes)], "out.jpg", { type: "image/jpeg" })
  }
  const dir = {
    getFileHandle: async () => file,
    removeEntry: async (name: string) => void removed.push(name)
  } as unknown as FileSystemDirectoryHandle
  return { dir, bytes, removed, isClosed: () => closed }
}

describe("byte sinks", () => {
  it("OPFS sink appends in order and returns the finished file", async () => {
    const f = fakeDir()
    const sink = (await opfsFileSink(f.dir, "out.jpg", "image/jpeg"))!
    await sink.write(new Uint8Array([1, 2]))
    await sink.write(new Uint8Array([3]))
    const file = await sink.close()
    expect(Array.from(new Uint8Array(await file.arrayBuffer()))).toEqual([1, 2, 3])
    expect(file.type).toBe("image/jpeg")
    expect(f.isClosed()).toBe(true)
  })

  it("OPFS sink turns a short write into a storage error and abort deletes the file", async () => {
    const f = fakeDir(true)
    const sink = (await opfsFileSink(f.dir, "out.jpg", "image/jpeg"))!
    await expect(sink.write(new Uint8Array([1]))).rejects.toBeInstanceOf(ExportStorageError)
    await sink.abort()
    expect(f.removed).toEqual(["out.jpg"])
  })

  it("writable sink streams into a picked folder's file", async () => {
    const written: unknown[] = []
    let aborted = false
    const writable = {
      write: async (b: unknown) => void written.push(b),
      close: async () => undefined,
      abort: async () => void (aborted = true)
    } as unknown as FileSystemWritableFileStream
    const sink = writableSink(writable, async () => new Blob(["ok"]))
    await sink.write(new Uint8Array([9]))
    expect(await (await sink.close()).text()).toBe("ok")
    await sink.abort()
    expect([written.length, aborted]).toEqual([1, true])
  })

  it("memory sink joins its chunks", async () => {
    const sink = memorySink(100, "image/tiff")
    await sink.write(new Uint8Array([1]))
    await sink.write(new Uint8Array([2]))
    expect((await sink.close()).size).toBe(2)
  })

  it("memory sink refuses to grow past its limit, and abort empties it", async () => {
    const sink = memorySink(2, "image/tiff")
    await sink.write(new Uint8Array([1, 2]))
    await expect(sink.write(new Uint8Array([3]))).rejects.toBeInstanceOf(ExportStorageError)
    await sink.abort()
    await sink.write(new Uint8Array([4, 5]))
    expect(Array.from(new Uint8Array(await (await sink.close()).arrayBuffer()))).toEqual([4, 5])
  })
})

describe("export scratch cleanup with a resumable batch", () => {
  it("keeps the interrupted batch's outputs and removes everything else", async () => {
    const removed: string[] = []
    const out = {
      keys: async function* () {
        yield "old-job"
        yield "keep-job"
      },
      removeEntry: async (name: string) => void removed.push(`out/${name}`)
    }
    const root = {
      getDirectoryHandle: async (name: string) => {
        if (name !== EXPORT_OUT_DIR) throw new DOMException("x", "NotFoundError")
        return out
      },
      removeEntry: async (name: string) => void removed.push(name)
    } as unknown as FileSystemDirectoryHandle
    expect(await cleanupExportScratch(root, "keep-job")).toBe(2)
    expect(removed).toEqual(["out/old-job", EXPORT_TMP_DIR])
  })
})

describe("fileHandleInDirectory", () => {
  it("creates missing subfolders and the file", async () => {
    const made: string[] = []
    const dir = (path: string): FileSystemDirectoryHandle =>
      ({
        getDirectoryHandle: async (n: string) => (made.push(`${path}${n}/`), dir(`${path}${n}/`)),
        getFileHandle: async (n: string) => (made.push(`${path}${n}`), { name: n })
      }) as unknown as FileSystemDirectoryHandle
    const h = await fileHandleInDirectory(dir(""), "2026/trip/IMG_1.jpg")
    expect(h.name).toBe("IMG_1.jpg")
    expect(made).toEqual(["2026/", "2026/trip/", "2026/trip/IMG_1.jpg"])
  })
})
