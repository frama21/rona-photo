import { EXPORT_OUT_DIR, EXPORT_TMP_DIR } from "@/core/storage/constants/export-scratch.constants"

/**
 * The OPFS root, or null when OPFS is unavailable.
 * @returns The root directory handle, or null.
 */
async function opfsRoot(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.getDirectory) return null
  try {
    return await navigator.storage.getDirectory()
  } catch {
    return null
  }
}

/**
 * Removes every finished output except the resumable batch's.
 * @param dir - The OPFS root.
 * @param keep - The batch whose outputs stay.
 * @returns How many entries were removed.
 */
async function removeOtherOutputs(dir: FileSystemDirectoryHandle, keep: string): Promise<number> {
  let removed = 0
  try {
    const out = await dir.getDirectoryHandle(EXPORT_OUT_DIR)
    const entries = (out as FileSystemDirectoryHandle & { keys(): AsyncIterable<string> }).keys()
    for await (const name of entries)
      if (name !== keep) {
        await out.removeEntry(name, { recursive: true })
        removed++
      }
  } catch {
    // No outputs folder.
  }
  return removed
}

/**
 * Deletes the export scratch folders (source tile caches and unshared outputs) left behind by a crashed or closed
 * tab. Runs at app start, before any export can begin; missing folders and an unavailable OPFS are not errors.
 * @param root - The OPFS root; defaults to `navigator.storage.getDirectory()`.
 * @param keepOutputsOf - An interrupted batch that can be resumed: its finished outputs are kept.
 * @returns How many folders were removed.
 */
export async function cleanupExportScratch(
  root?: FileSystemDirectoryHandle,
  keepOutputsOf?: string | null
): Promise<number> {
  const dir = root ?? (await opfsRoot())
  if (!dir) return 0
  let removed = 0
  if (keepOutputsOf) {
    removed += await removeOtherOutputs(dir, keepOutputsOf)
    await dir.removeEntry(EXPORT_TMP_DIR, { recursive: true }).then(
      () => removed++,
      () => undefined
    )
    return removed
  }
  for (const name of [EXPORT_TMP_DIR, EXPORT_OUT_DIR]) {
    try {
      await dir.removeEntry(name, { recursive: true })
      removed++
    } catch {
      // NotFoundError: nothing left over.
    }
  }
  return removed
}
