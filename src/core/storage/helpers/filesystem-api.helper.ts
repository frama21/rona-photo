/**
 * File System Access API helpers (PRD FR-SYS-002, TDD §6.1).
 * Directory-bound projects keep a persistent handle (stored in IndexedDB);
 * browsers without the API fall back to <input type="file"> / drag-and-drop,
 * in which case originals are copied into OPFS by the import pipeline.
 */

import { fileExtension } from "@/core/codecs/decode/helpers/formats.helper"
import { idbKV } from "../services/idb-client.service"
import { IMPORTABLE_EXTENSIONS, RAW_EXTENSIONS } from "@/core/codecs/decode/constants/formats.constant"
import type { FolderJSONRead, ScannedFile } from "@/core/storage/types/filesystem-api.types"
import { HANDLE_KEY_PREFIX } from "@/core/storage/constants/filesystem-api.constant"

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
 * pair collides (Lightroom's `.xmp` belongs to the raw), else the first. Returns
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
 * Opens the native directory picker. Returns null if cancelled/unsupported.
 * @param mode - The permission to request.
 * @returns The chosen folder, or null.
 */
export async function pickDirectory(
  mode: "read" | "readwrite" = "readwrite"
): Promise<FileSystemDirectoryHandle | null> {
  if (!supportsFileSystemAccess()) return null
  try {
    return await window.showDirectoryPicker!({ id: "rona-project", mode })
  } catch {
    return null // user cancelled
  }
}

/** Entries read between two yields to the event loop while scanning (keeps a huge folder from freezing the UI). */
const SCAN_YIELD_EVERY = 200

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
 * Reads a file's text from a directory handle, or null if absent/unreadable.
 * @param root - The folder.
 * @param fileName - The file's path inside it.
 * @returns The text, or null.
 */
async function readFileText(root: FileSystemDirectoryHandle, fileName: string): Promise<string | null> {
  const file = await getFileFromPath(root, fileName)
  if (!file) return null
  try {
    return await file.text()
  } catch {
    return null
  }
}

/**
 * Writes `data` as JSON into the project folder with a last-good `.bak` sibling
 * (FR-CAT-001). The File System Access API's `createWritable()` commits on
 * close (a swap-file rename), and we keep the previous contents in `.bak` first,
 * so a crash mid-write can always be recovered. Throws on a failed main write
 * so the caller can flag the save as errored.
 * @param root - The project folder.
 * @param fileName - The JSON file's name.
 * @param data - The value to serialise.
 */
export async function atomicWriteJSONInDirectory(
  root: FileSystemDirectoryHandle,
  fileName: string,
  data: unknown
): Promise<void> {
  const json = JSON.stringify(data)
  const current = await readFileText(root, fileName)
  if (current !== null && !(await wouldShrinkBackup(root, `${fileName}.bak`, current))) {
    // Best-effort backup; its failure must not block the main write.
    await writeFileInDirectory(root, `${fileName}.bak`, current)
  }
  const ok = await writeFileInDirectory(root, fileName, json)
  if (!ok) throw new Error("Failed to write project database to folder")
}

/**
 * How many entries a database JSON's `images` array holds (0 when unreadable or not a database).
 * @param text - The file's text.
 * @returns The image count.
 */
function imageCountOf(text: string): number {
  try {
    const images = (JSON.parse(text) as { images?: unknown }).images
    return Array.isArray(images) ? images.length : 0
  } catch {
    return 0
  }
}

/**
 * True when rotating `current` into the `.bak` would replace a populated backup with an empty or unreadable
 * database — the good copy is then kept, so one bad save can never take the last recoverable state with it.
 * @param root - The project folder.
 * @param bakName - The backup file's name.
 * @param current - The main file's text about to be rotated.
 * @returns Whether the rotation must be skipped.
 */
async function wouldShrinkBackup(
  root: FileSystemDirectoryHandle,
  bakName: string,
  current: string
): Promise<boolean> {
  if (imageCountOf(current) > 0) return false
  const bak = await readFileText(root, bakName)
  return bak !== null && imageCountOf(bak) > 0
}

/**
 * Reads the in-folder JSON like {@link readJSONFromDirectory}, but tells "nothing there" apart from "there but
 * unreadable" — the caller must never overwrite the latter.
 * @param root - The project folder.
 * @param fileName - The JSON file's name.
 * @returns The parsed value and which copy it came from, `missing` when neither file exists, or `corrupt` when a
 * file exists but neither copy parses.
 */
export async function readJSONFromDirectoryStatus<T>(
  root: FileSystemDirectoryHandle,
  fileName: string
): Promise<FolderJSONRead<T>> {
  let found = false
  for (const [name, source] of [
    [fileName, "main"],
    [`${fileName}.bak`, "bak"]
  ] as const) {
    const text = await readFileText(root, name)
    if (text === null) continue
    found = true
    try {
      return { status: "ok", data: JSON.parse(text) as T, source }
    } catch {
      // Try the backup next.
    }
  }
  return found ? { status: "corrupt" } : { status: "missing" }
}

/**
 * Reads the in-folder JSON, recovering from the `.bak` if the main is bad.
 * @param root - The project folder.
 * @param fileName - The JSON file's name.
 * @returns The parsed value, or null when neither copy is readable.
 */
export async function readJSONFromDirectory<T>(
  root: FileSystemDirectoryHandle,
  fileName: string
): Promise<T | null> {
  for (const name of [fileName, `${fileName}.bak`]) {
    const text = await readFileText(root, name)
    if (text === null) continue
    try {
      return JSON.parse(text) as T
    } catch {
      // Try the backup next.
    }
  }
  return null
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

// ---- Save/download helpers ----------------------------------------------

/**
 * Downloads a blob with no dialog. Batch exports use this (or a folder handle)
 * so a 50-photo export never opens 50 save pickers.
 * @param blob - The file contents.
 * @param fileName - The download's file name.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Saves a blob via the save-file picker when available, else <a download>.
 * @param blob - The file contents.
 * @param suggestedName - The file name to suggest.
 * @returns `saved`, or `cancelled` when the user closed the picker.
 */
export async function saveBlob(blob: Blob, suggestedName: string): Promise<"saved" | "cancelled"> {
  if (typeof window.showSaveFilePicker === "function") {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName })
      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return "saved"
    } catch (err) {
      if ((err as DOMException).name === "AbortError") return "cancelled"
      // fall through to anchor download
    }
  }
  downloadBlob(blob, suggestedName)
  return "saved"
}
