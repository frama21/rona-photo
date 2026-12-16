/** The files a user picked or dropped, as the import takes them: photos with their sidecars attached. */
import { isRawName, pathStem, sidecarInfo, sidecarOwners } from "@/core/storage/helpers"
import type { ScannedFile } from "@/core/storage/types"

/**
 * Pairs sidecar entries in a scanned list to their images by path stem
 * (directory-qualified, so an IMG_1.xmp in one folder can't attach to an
 * IMG_1.jpg in another) and drops the sidecar entries themselves. Shared by the
 * file-picker and drag-drop routes; `scanDirectory` does its own per-level pass.
 * @param scanned - The scanned files, sidecars included.
 * @returns The image files with their sidecars attached.
 */
export function attachSidecars(scanned: ScannedFile[]): ScannedFile[] {
  const sidecars = new Map<string, { rona?: File; xmp?: File }>()
  for (const s of scanned) {
    const side = sidecarInfo(s.relativePath)
    if (side) {
      const entry = sidecars.get(side.stem) ?? {}
      entry[side.kind] = s.file
      sidecars.set(side.stem, entry)
    }
  }
  const images = scanned.filter(s => !sidecarInfo(s.relativePath)) // a sidecar is never a photo
  // A shared-stem sidecar (raw+JPEG pair) attaches only to its owner image.
  const owners = sidecarOwners(
    images.map(s => ({ stem: pathStem(s.relativePath), raw: isRawName(s.relativePath) }))
  )
  return images.map((s, i) => {
    const sidecar = owners.has(i) ? sidecars.get(pathStem(s.relativePath)) : undefined
    return sidecar ? { ...s, sidecar } : s
  })
}

/**
 * Converts a FileList / File[] (input element or drag-drop) into ScannedFiles.
 * @param files - The picked or dropped files.
 * @returns The files with relative paths and sidecars attached.
 */
export function toScannedFiles(files: Iterable<File>): ScannedFile[] {
  const raw: ScannedFile[] = []
  for (const file of files) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath
    raw.push({ file, relativePath: rel && rel.length > 0 ? rel : file.name })
  }
  return attachSidecars(raw)
}
