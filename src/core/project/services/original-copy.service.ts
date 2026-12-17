/**
 * A folder project's originals (PRD FR-CAT-001): a photo from outside the project folder is copied into it, with the
 * sidecars read beside it. Nothing that is already there is written over, and a file already there is not copied again.
 */
import { fingerprint, fullHash } from "@/core/entities/catalog"
import type { ImageRecord } from "@/core/entities/image-record"
import { scanDirectory } from "@/core/storage/helpers"
import type { ScannedFile } from "@/core/storage/types"
import type { OriginalKeeper } from "../types"

/**
 * Whether two files hold the same bytes (sampled first: most differing files are told apart without a full read).
 * @param a - One file.
 * @param b - The other.
 * @returns True when they do.
 */
const sameBytes = async (a: Blob, b: Blob): Promise<boolean> =>
  a.size === b.size &&
  (await fingerprint(a)) === (await fingerprint(b)) &&
  (await fullHash(a)) === (await fullHash(b))

/**
 * What a folder holds under a name. Only "not found" counts as free: an unreadable file must not be written over.
 * @param dir - The folder.
 * @param name - The name.
 * @returns The file, "folder" for a subfolder of that name, or null when the name is free.
 */
async function lookUp(dir: FileSystemDirectoryHandle, name: string): Promise<File | "folder" | null> {
  try {
    return await (await dir.getFileHandle(name)).getFile()
  } catch (err) {
    const kind = (err as DOMException).name
    if (kind === "NotFoundError") return null
    if (kind === "TypeMismatchError") return "folder"
    throw err
  }
}

/**
 * Writes a new file; a failed write leaves nothing behind.
 * @param dir - The folder.
 * @param name - A name that is free.
 * @param data - The contents.
 */
async function writeNew(dir: FileSystemDirectoryHandle, name: string, data: Blob): Promise<void> {
  const handle = await dir.getFileHandle(name, { create: true })
  let writable: FileSystemWritableFileStream | undefined
  try {
    writable = await handle.createWritable()
    await writable.write(data)
    await writable.close()
  } catch (err) {
    await writable?.abort?.().catch(() => undefined)
    await dir.removeEntry(name).catch(() => undefined)
    throw err
  }
}

/**
 * Creates the keeper of one import into a folder project. Call `keep` for one photo at a time: it picks free names.
 * @param folder - The project folder.
 * @returns The keeper.
 */
export function createFolderOriginals(folder: FileSystemDirectoryHandle): OriginalKeeper {
  /** The folder's photos before the first copy, for files picked without a handle. */
  let present: Promise<ScannedFile[]> | null = null
  /** Paths this import wrote. */
  const mine = new Set<string>()
  /** How to take back what was written for a photo. */
  const undos = new Map<string, Array<() => Promise<void>>>()

  /**
   * Where the folder already holds this file.
   * @param scanned - The file to import.
   * @returns Its path in the project, or null when it is not there.
   */
  const find = async ({ file, handle, relativePath }: ScannedFile): Promise<string | null> => {
    const inside = handle ? await folder.resolve(handle).catch(() => null) : null
    if (inside) return inside.join("/")
    // The file input and drag and drop give no handle: the same name and the same bytes mean the same file.
    present ??= scanDirectory(folder, true)
    const named = (await present).filter(s => s.file.name === file.name)
    // The path it was offered under comes first.
    named.sort((a, b) => Number(b.relativePath === relativePath) - Number(a.relativePath === relativePath))
    for (const s of named) if (await sameBytes(s.file, file)) return s.relativePath
    return null
  }

  /**
   * Whether a stem's sidecar names can be used by a photo: free, its own, or written by this import (a raw+JPEG pair).
   * @param dir - The folder.
   * @param prefix - The folder's path, with a trailing slash.
   * @param stem - The candidate name without extension.
   * @param sidecar - The photo's sidecars.
   * @returns The sidecars still to write, or null when a name is taken.
   */
  const sidecarWrites = async (
    dir: FileSystemDirectoryHandle,
    prefix: string,
    stem: string,
    sidecar: ScannedFile["sidecar"]
  ): Promise<Array<[string, File]> | null> => {
    const writes: Array<[string, File]> = []
    for (const [kind, suffix] of [
      ["rona", ".rona.json"],
      ["xmp", ".xmp"]
    ] as const) {
      const name = stem + suffix
      const own = sidecar?.[kind]
      const there = await lookUp(dir, name)
      if (there === null) {
        if (own) writes.push([name, own])
      } else if (there === "folder" || !(own ? await sameBytes(there, own) : mine.has(prefix + name))) return null
    }
    return writes
  }

  /**
   * Copies a photo and its sidecars to where its record points, or to the first free numbered name (`foto-1.jpg`).
   * @param id - The photo's record.
   * @param scanned - The file and its sidecars.
   * @returns The path of the copy (or of an identical file an earlier import left under that name).
   */
  const copy = async (id: string, { file, relativePath, sidecar }: ScannedFile): Promise<string> => {
    // A leading dot would hide the copy from the next scan of the folder.
    const parts = relativePath.split("/").map(part => part.replace(/^\./, "_"))
    const wanted = parts.pop()!
    let dir = folder
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true })
    const prefix = parts.map(part => `${part}/`).join("")
    const dot = wanted.lastIndexOf(".")
    for (let n = 0; ; n++) {
      const stem = n ? `${wanted.slice(0, dot)}-${n}` : wanted.slice(0, dot)
      const name = stem + wanted.slice(dot)
      const there = await lookUp(dir, name)
      if (there && there !== "folder" && (await sameBytes(there, file))) return prefix + name
      const writes = there === null ? await sidecarWrites(dir, prefix, stem, sidecar) : null
      if (!writes) continue
      const made: Array<() => Promise<void>> = []
      undos.set(id, made)
      for (const [target, data] of [[name, file] as const, ...writes]) {
        await writeNew(dir, target, data)
        mine.add(prefix + target)
        made.push(() => dir.removeEntry(target))
      }
      return prefix + name
    }
  }

  /**
   * Removes the files this import wrote for a photo.
   * @param record - The photo.
   */
  const undo = async (record: ImageRecord): Promise<void> => {
    for (const remove of undos.get(record.id) ?? []) await remove().catch(() => undefined)
    undos.delete(record.id)
  }

  return {
    /**
     * Makes sure the folder holds the photo, and points its record there.
     * @param record - The new photo (mutated).
     * @param scanned - Its file.
     */
    async keep(record: ImageRecord, scanned: ScannedFile): Promise<void> {
      try {
        const path = (await find(scanned)) ?? (await copy(record.id, scanned))
        record.relativePath = path
        record.fileName = path.slice(path.lastIndexOf("/") + 1)
      } catch (err) {
        await undo(record)
        throw err
      }
    },
    undo
  }
}
