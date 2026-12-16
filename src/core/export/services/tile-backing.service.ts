/** Where the source tile cache keeps its blocks: one OPFS file, IndexedDB, or memory as the last resort. */

import { ExportStorageError, idbFiles } from "@/core/storage/services"
import type { TileBacking } from "@/core/export/types"

/**
 * Runs a storage call, turning quota and "no storage" failures into {@link ExportStorageError}.
 * @param fn - The call.
 * @returns Its result.
 */
async function guarded<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    throw new ExportStorageError(err)
  }
}

/**
 * Block storage in one OPFS file through a synchronous access handle (workers only): block `i` sits at
 * `i × blockBytes`, so reads and writes never touch more than one block.
 * @param dir - The photo's scratch folder.
 * @param blockBytes - Bytes per block.
 * @returns The backing, or null when sync access handles are unavailable here.
 */
export async function opfsTileBacking(
  dir: FileSystemDirectoryHandle,
  blockBytes: number
): Promise<TileBacking | null> {
  const file = await dir.getFileHandle("source.bin", { create: true })
  const open = (
    file as FileSystemFileHandle & { createSyncAccessHandle?: () => Promise<FileSystemSyncAccessHandle> }
  ).createSyncAccessHandle
  if (typeof open !== "function") return null
  const handle = await open.call(file)
  return {
    kind: "opfs",
    write: (i, bytes) =>
      guarded(() => {
        if (handle.write(bytes, { at: i * blockBytes }) !== bytes.byteLength) throw new Error("short write")
      }),
    read: async (i, into) => {
      handle.read(into, { at: i * blockBytes })
    },
    dispose: async () => {
      handle.close()
    }
  }
}

/**
 * Block storage in IndexedDB, one Blob per block (the browser may keep Blobs on disk).
 * @param prefix - Key prefix unique to the photo.
 * @returns The backing.
 */
export function idbTileBacking(prefix: string): TileBacking {
  return {
    kind: "idb",
    write: (i, bytes) => guarded(() => idbFiles.write(`${prefix}/${i}`, new Blob([bytes.slice()]))),
    read: async (i, into) => {
      const blob = await idbFiles.read(`${prefix}/${i}`)
      if (blob instanceof Blob) into.set(new Uint8Array(await blob.arrayBuffer()))
    },
    dispose: () => idbFiles.deleteWithPrefix(`${prefix}/`)
  }
}

/**
 * Last-resort block storage in memory, for when neither OPFS nor IndexedDB works and the cache fits the budget.
 * @returns The backing.
 */
export function memoryTileBacking(): TileBacking {
  const blocks = new Map<number, Uint8Array>()
  return {
    kind: "memory",
    write: async (i, bytes) => {
      blocks.set(i, bytes.slice())
    },
    read: async (i, into) => {
      const b = blocks.get(i)
      if (b) into.set(b)
    },
    dispose: async () => {
      blocks.clear()
    }
  }
}
