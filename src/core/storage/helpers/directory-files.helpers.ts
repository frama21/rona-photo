/**
 * Reading, writing and permission of one file or folder handle. Apart from filesystem-api.helpers because nothing on the
 * first screen calls these, and a module goes into the startup download as a whole.
 */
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
