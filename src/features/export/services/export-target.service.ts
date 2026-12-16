/** Where an exported photo lands. An original is never written over: the export takes a numbered name instead. */
import { fileHandleInDirectory, getFileFromPath } from "@/core/storage/helpers"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { ExportDestination, ExportPlace, ExportSite, ResolvedTarget } from "@/features/export/types"
import { ExportPhotoError } from "./export-photo-error.service"

/**
 * The last part of a path.
 * @param path - The path.
 * @returns The file name.
 */
const baseName = (path: string): string => path.slice(path.lastIndexOf("/") + 1)

/**
 * The folder part of a path.
 * @param path - The path.
 * @returns The folder, "" at the top.
 */
export const parentOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf("/"), 0))

/**
 * What one export needs to know to place its files.
 * @param destination - Downloads, a folder, next to the originals, or the share queue.
 * @param projectRoot - The folder of the project the photos belong to, if it has one.
 * @param photos - All photos of that project: their files are the ones to protect.
 * @param taken - Names this batch wrote before (it was interrupted, or some photos failed).
 * @returns The site, shared by the photos of the batch.
 */
export async function openExportSite(
  destination: ExportDestination,
  projectRoot: FileSystemDirectoryHandle | null,
  photos: ImageRecord[],
  taken: readonly string[] = []
): Promise<ExportSite> {
  const root = (destination.kind === "folder" && destination.directory) || null
  // A chosen folder inside the project folder counts as in the project.
  const within = root && projectRoot ? await projectRoot.resolve(root).catch(() => null) : null
  const originals = new Map<string, ImageRecord[]>()
  for (const photo of photos) {
    for (const name of new Set([photo.fileName.toLowerCase(), baseName(photo.relativePath).toLowerCase()])) {
      const same = originals.get(name)
      if (same) same.push(photo)
      else originals.set(name, [photo])
    }
  }
  return {
    kind: destination.kind,
    root: destination.kind === "source" ? projectRoot : root,
    projectRoot,
    folderInProject: destination.kind === "source" ? "" : (within?.join("/") ?? null),
    originals,
    taken: new Set(taken.map(path => path.toLowerCase()))
  }
}

/**
 * Whether a place belongs to one of the project's own photos.
 * @param site - The export's site.
 * @param path - The path below the site's folder.
 * @param file - What is there now, if anything.
 * @returns True when writing there could destroy an original.
 */
async function isOriginal(site: ExportSite, path: string, file: File | null): Promise<boolean> {
  const inProject = projectPath(site, path)
  for (const photo of site.originals.get(baseName(path).toLowerCase()) ?? []) {
    if (inProject === photo.relativePath) return true
    if (!file) continue
    // The folder may be the one the photos were imported from, or a parent of the project's.
    if (file.size === photo.fileSize) return true
    // Windows and macOS find `foto.JPG` under `foto.jpg`.
    if (!site.projectRoot || inProject?.toLowerCase() !== photo.relativePath.toLowerCase()) continue
    const original = await getFileFromPath(site.projectRoot, photo.relativePath)
    if (original?.size === file.size && original.lastModified === file.lastModified) return true
  }
  return false
}

/**
 * A path below the export's folder, as seen from the project folder.
 * @param site - The export's site.
 * @param path - The path below the site's folder.
 * @returns The path in the project, or null when the export goes elsewhere.
 */
function projectPath(site: ExportSite, path: string): string | null {
  if (site.folderInProject === null) return null
  return site.folderInProject ? `${site.folderInProject}/${path}` : path
}

/**
 * Picks the file an export writes: the name it asks for, or the first free numbered one (`foto-1.jpg`) when that name
 * is an original or was already used in this batch. An older export of the same name is replaced.
 * @param site - The export's site; the chosen name is taken from then on.
 * @param fileName - The name asked for.
 * @param folder - The folder below the site's folder it goes to ("" = the site's folder itself).
 * @returns The path below the site's folder, the path in the project if it is inside, and whether a file is there.
 */
export async function placeExport(site: ExportSite, fileName: string, folder = ""): Promise<ExportPlace> {
  const wanted = folder ? `${folder}/${fileName}` : fileName
  /**
   * The file at a path now. An empty one is what a killed export leaves: there is nothing to keep.
   * @param path - The path below the site's folder.
   * @returns The file, or null.
   */
  const read = async (path: string) => {
    const file = site.root && (await getFileFromPath(site.root, path))
    return file?.size ? file : null
  }
  let path = wanted
  let existing = await read(path)
  if (site.taken.has(path.toLowerCase()) || (await isOriginal(site, path, existing))) {
    const dot = wanted.lastIndexOf(".")
    for (let n = 1; n === 1 || existing || site.taken.has(path.toLowerCase()); n++) {
      path = `${wanted.slice(0, dot)}-${n}${wanted.slice(dot)}`
      existing = await read(path)
    }
  }
  site.taken.add(path.toLowerCase())
  return { path, inProject: projectPath(site, path), exists: existing !== null }
}

/**
 * Where one photo's file goes: a file handle in the chosen folder or next to the original (the worker streams into
 * it), or OPFS for downloads.
 * @param site - The export's site.
 * @param fileName - The file name asked for.
 * @param image - The photo.
 * @returns The worker target, the place, and how to delete a partial file if the photo fails.
 */
export async function resolveTarget(
  site: ExportSite,
  fileName: string,
  image: ImageRecord
): Promise<ResolvedTarget> {
  const { root } = site
  if (!root && (site.kind === "source" || site.kind === "folder")) throw new ExportPhotoError("write")
  const place = await placeExport(site, fileName, site.kind === "source" ? parentOf(image.relativePath) : "")
  if (!root) return { place, target: { kind: "opfs", fileName: place.path }, remove: async () => undefined }
  const handle = await fileHandleInDirectory(root, place.path).catch((cause: unknown) => {
    throw new ExportPhotoError("write", { cause })
  })
  return {
    place,
    target: { kind: "handle", handle },
    remove: async () => {
      // An unfinished write never reaches a file that was there before: only the empty one made here goes away.
      if (place.exists) return
      const parts = place.path.split("/")
      let dir = root
      for (const segment of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(segment)
      await dir.removeEntry(parts.at(-1) ?? "").catch(() => undefined)
    }
  }
}
