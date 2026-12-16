/**
 * File System Access API helpers (PRD FR-SYS-002, TDD §6.1).
 * Directory-bound projects keep a persistent handle (stored in IndexedDB);
 * browsers without the API fall back to <input type="file"> / drag-and-drop,
 * in which case originals are copied into OPFS by the import pipeline.
 */

import { fileExtension } from "@/core/codecs/decode/helpers"
import { idbKV } from "../services/idb-client.service"
import { IMPORTABLE_EXTENSIONS, RAW_EXTENSIONS } from "@/core/codecs/decode/constants"
import type { ScannedFile } from "@/core/storage/types"
import { HANDLE_KEY_PREFIX, SCAN_YIELD_EVERY } from "@/core/storage/constants"

/**
 * Whether a filename/path is a RAW format (its .xmp sidecar owns the pair).
 * @param path - The file name or path.
 * @returns True for a RAW extension.
 */
export function isRawName(path: string): boolean {
  return RAW_EXTENSIONS.has(fileExtension(path))
}

/**
 * Picks the one image that owns a shared-stem sidecar: the RAW if a raw+JPEG
 * pair collides (a camera-raw `.xmp` belongs to the raw), else the first. Returns
 * a set of "owner" indices into `stems`.
 * @param stems - Each image's stem and whether it is RAW.
 * @returns Indices of the images that own their sidecar.
 */
export function sidecarOwners(stems: Array<{ stem: string; raw: boolean }>): Set<number> {
  const owner = new Map<string, number>()
  stems.forEach((s, i) => {
    const cur = owner.get(s.stem)
    if (cur === undefined || (s.raw && !stems[cur].raw)) owner.set(s.stem, i)
  })
  return new Set(owner.values())
}

/**
 * Whether folder binding (File System Access API) is available.
 * @returns True when `showDirectoryPicker` exists.
 */
export function supportsFileSystemAccess(): boolean {
  return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function"
}

export { fileExtension }

/**
 * Path minus its final extension, lowercased — the join key an image shares with its sidecars.
 * @param path - The file path.
 * @returns The lowercased path without its extension.
 */
export function pathStem(path: string): string {
  const lower = path.toLowerCase()
  const slash = lower.lastIndexOf("/")
  const dot = lower.lastIndexOf(".")
  return dot > slash ? lower.slice(0, dot) : lower
}

/**
 * Classifies a develop sidecar by name/path, returning its join stem + kind (or null).
 * @param path - The file name or path.
 * @returns The sidecar kind and stem, or null when it is not a sidecar.
 */
export function sidecarInfo(path: string): { kind: "rona" | "xmp"; stem: string } | null {
  const lower = path.toLowerCase()
  if (lower.endsWith(".rona.json")) return { kind: "rona", stem: lower.slice(0, -".rona.json".length) }
  if (lower.endsWith(".xmp")) return { kind: "xmp", stem: lower.slice(0, -".xmp".length) }
  return null
}

/**
 * Lets the event loop run input and paint before the scan continues.
 * @returns A promise that resolves on a later task.
 */
function yieldToEventLoop(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler
  return scheduler?.yield ? scheduler.yield() : new Promise(resolve => setTimeout(resolve, 0))
}

/**
 * Recursively scans a directory handle for importable image files.
 * @param dir - The folder to scan.
 * @param recursive - Whether to descend into subfolders.
 * @param prefix - Path prefix for the results (used by the recursion).
 * @returns The image files with their relative paths and sidecars.
 */
export async function scanDirectory(
  dir: FileSystemDirectoryHandle,
  recursive: boolean,
  prefix = ""
): Promise<ScannedFile[]> {
  const results: ScannedFile[] = []
  const images: Array<{ file: File; relativePath: string; handle: FileSystemFileHandle; stem: string }> = []
  const sidecars = new Map<string, { rona?: File; xmp?: File }>()
  const subdirs: FileSystemDirectoryHandle[] = []

  let seen = 0
  for await (const [name, handle] of dir.entries()) {
    if (++seen % SCAN_YIELD_EVERY === 0) await yieldToEventLoop()
    if (name.startsWith(".")) continue
    if (handle.kind === "file") {
      const fileHandle = handle as FileSystemFileHandle
      const side = sidecarInfo(name)
      if (side) {
        // Sidecars are matched by bare-name stem within this directory level.
        const entry = sidecars.get(side.stem) ?? {}
        entry[side.kind] = await fileHandle.getFile()
        sidecars.set(side.stem, entry)
      } else if (IMPORTABLE_EXTENSIONS.has(fileExtension(name))) {
        images.push({
          file: await fileHandle.getFile(),
          relativePath: prefix + name,
          handle: fileHandle,
          stem: pathStem(name)
        })
      }
    } else if (recursive) {
      subdirs.push(handle as FileSystemDirectoryHandle)
    }
  }

  // A shared-stem sidecar (raw+JPEG pair) attaches only to its owner image.
  const owners = sidecarOwners(images.map(img => ({ stem: img.stem, raw: isRawName(img.file.name) })))
  images.forEach((img, i) => {
    const sidecar = owners.has(i) ? sidecars.get(img.stem) : undefined
    results.push({
      file: img.file,
      relativePath: img.relativePath,
      handle: img.handle,
      ...(sidecar ? { sidecar } : {})
    })
  })
  for (const sub of subdirs) {
    results.push(...(await scanDirectory(sub, true, `${prefix}${sub.name}/`)))
  }
  return results
}

/**
 * Resolves a file inside a root handle from its relative path.
 * @param root - The project folder.
 * @param relativePath - The file's path inside it.
 * @returns The file, or null when it cannot be read.
 */
export async function getFileFromPath(
  root: FileSystemDirectoryHandle,
  relativePath: string
): Promise<File | null> {
  try {
    const segments = relativePath.split("/")
    let dir = root
    for (const segment of segments.slice(0, -1)) {
      dir = await dir.getDirectoryHandle(segment)
    }
    const handle = await dir.getFileHandle(segments.at(-1)!)
    return await handle.getFile()
  } catch {
    return null
  }
}

/**
 * Writes a file (e.g. sidecar) next to the originals inside the project folder.
 * @param root - The project folder.
 * @param relativePath - Where to write, relative to the folder.
 * @param data - The file contents.
 * @returns True when the write succeeded.
 */
export async function writeFileInDirectory(
  root: FileSystemDirectoryHandle,
  relativePath: string,
  data: Blob | string
): Promise<boolean> {
  try {
    const handle = await fileHandleInDirectory(root, relativePath)
    const writable = await handle.createWritable()
    await writable.write(data)
    await writable.close()
    return true
  } catch {
    return false
  }
}

/**
 * A file handle at a relative path inside a folder, creating the file and any missing subfolders. The export
 * worker writes to it directly (streaming), so no whole file ever crosses threads.
 * @param root - The folder.
 * @param relativePath - Path inside it, `/`-separated.
 * @returns The file handle.
 */
export async function fileHandleInDirectory(
  root: FileSystemDirectoryHandle,
  relativePath: string
): Promise<FileSystemFileHandle> {
  const segments = relativePath.split("/")
  let dir = root
  for (const segment of segments.slice(0, -1)) dir = await dir.getDirectoryHandle(segment, { create: true })
  return dir.getFileHandle(segments.at(-1)!, { create: true })
}

/**
 * Permanently removes a file inside the project folder (PRD FR-META-003).
 * A file that is already gone counts as success — the caller wants it absent,
 * and re-deleting a rejected photo should not report a failure.
 * @param root - The project folder.
 * @param relativePath - The file's path inside it.
 * @returns True when the file is gone.
 */
export async function deleteFileInDirectory(
  root: FileSystemDirectoryHandle,
  relativePath: string
): Promise<boolean> {
  try {
    const segments = relativePath.split("/")
    let dir = root
    for (const segment of segments.slice(0, -1)) {
      dir = await dir.getDirectoryHandle(segment)
    }
    await dir.removeEntry(segments.at(-1)!)
    return true
  } catch (err) {
    return (err as DOMException)?.name === "NotFoundError"
  }
}

/**
 * Remembers a project's folder handle in IndexedDB so it can be reopened later.
 * @param projectId - The project id.
 * @param handle - The folder handle.
 */
export async function persistDirectoryHandle(projectId: string, handle: FileSystemDirectoryHandle): Promise<void> {
  await idbKV.set(HANDLE_KEY_PREFIX + projectId, handle)
}

/**
 * The remembered folder handle of a project.
 * @param projectId - The project id.
 * @returns The handle, or null when none was saved.
 */
export async function loadDirectoryHandle(projectId: string): Promise<FileSystemDirectoryHandle | null> {
  const handle = await idbKV.get<FileSystemDirectoryHandle>(HANDLE_KEY_PREFIX + projectId)
  return handle ?? null
}

/**
 * Re-requests permission on a restored handle. Must be called from a user gesture.
 * @param handle - The restored folder handle.
 * @param mode - The permission needed.
 * @param request - Ask the user when not granted (needs a user gesture); false only checks.
 * @returns True when the permission is granted.
 */
export async function ensureHandlePermission(
  handle: FileSystemDirectoryHandle,
  mode: "read" | "readwrite" = "readwrite",
  request = true
): Promise<boolean> {
  const opts = { mode }
  // Handles without the permission API (OPFS, or browsers that ship handles
  // but not permissions) are already usable — absence is not a denial.
  if (typeof handle.queryPermission !== "function") return true
  if ((await handle.queryPermission(opts)) === "granted") return true
  if (!request || typeof handle.requestPermission !== "function") return false
  return (await handle.requestPermission(opts)) === "granted"
}
