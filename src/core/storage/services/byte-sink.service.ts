import type { ByteSink } from "@/core/codecs/encode/types/streaming-encoder.types"
import { ExportStorageError } from "./export-storage-error.service"

/**
 * A sink writing one OPFS file through a synchronous access handle (workers only); the finished file is read back
 * as an OPFS-backed `File`, which the browser keeps on disk rather than in memory.
 * @param dir - The folder.
 * @param name - The file name.
 * @param type - MIME type of the result.
 * @returns The sink, or null when sync access handles are unavailable here.
 */
export async function opfsFileSink(
  dir: FileSystemDirectoryHandle,
  name: string,
  type: string
): Promise<ByteSink | null> {
  const file = await dir.getFileHandle(name, { create: true })
  const open = (
    file as FileSystemFileHandle & { createSyncAccessHandle?: () => Promise<FileSystemSyncAccessHandle> }
  ).createSyncAccessHandle
  if (typeof open !== "function") return null
  const handle = await open.call(file)
  handle.truncate(0)
  let at = 0
  let open_ = true
  return {
    async write(bytes) {
      try {
        const n = handle.write(bytes, { at })
        if (n !== bytes.byteLength) throw new Error("short write")
        at += n
      } catch (err) {
        throw new ExportStorageError(err)
      }
    },
    async close() {
      handle.flush()
      handle.close()
      open_ = false
      const f = await file.getFile()
      return f.type === type ? f : new File([f], name, { type })
    },
    async abort() {
      if (open_) handle.close()
      open_ = false
      await dir.removeEntry(name).catch(() => undefined)
    }
  }
}

/**
 * A sink writing through a File System Access writable stream (a folder the user picked).
 * @param writable - The writable stream.
 * @param getFile - Reads the finished file back (for its size / delivery).
 * @returns The sink.
 */
export function writableSink(writable: FileSystemWritableFileStream, getFile: () => Promise<Blob>): ByteSink {
  return {
    write: async bytes => {
      await writable.write(bytes as BufferSource)
    },
    close: async () => {
      await writable.close()
      return getFile()
    },
    abort: () => writable.abort()
  }
}

/**
 * An in-memory sink for when no file storage exists; refuses to grow past `limitBytes` so it can never become the
 * whole-file-in-memory path it replaces for large images.
 * @param limitBytes - Maximum bytes held.
 * @param type - MIME type of the result.
 * @returns The sink.
 */
export function memorySink(limitBytes: number, type: string): ByteSink {
  let chunks: Uint8Array[] = []
  let size = 0
  return {
    write: async bytes => {
      size += bytes.byteLength
      if (size > limitBytes) throw new ExportStorageError(new Error("memory sink limit"))
      chunks.push(bytes.slice())
    },
    close: async () => {
      const blob = new Blob(chunks as BlobPart[], { type })
      chunks = []
      return blob
    },
    abort: async () => {
      chunks = []
      size = 0
    }
  }
}
