/** The browser's own dialogs: choosing a folder and saving a file. They need the page, so they live outside core. */
import { supportsFileSystemAccess } from "@/core/storage/helpers"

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
