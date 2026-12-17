/** The JSON database of a directory-mode project (FR-CAT-001): written with a last-good `.bak`, read back from either. */

import type { FolderJSONRead } from "@/core/storage/types"
import { getFileFromPath, writeFileInDirectory } from "./directory-files.helpers"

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
 * @returns False when the backup could not be written; that never blocks the main write.
 */
export async function atomicWriteJSONInDirectory(
  root: FileSystemDirectoryHandle,
  fileName: string,
  data: unknown
): Promise<boolean> {
  const json = JSON.stringify(data)
  const current = await readFileText(root, fileName)
  const backedUp =
    current === null ||
    (await wouldShrinkBackup(root, `${fileName}.bak`, current)) ||
    (await writeFileInDirectory(root, `${fileName}.bak`, current))
  const ok = await writeFileInDirectory(root, fileName, json)
  if (!ok || (await readFileText(root, fileName)) !== json)
    throw new Error("Failed to write project database to folder")
  return backedUp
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
