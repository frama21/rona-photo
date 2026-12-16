/**
 * Imported LUT registry: parsed LUTs are cached in-memory and persisted as
 * raw text in project storage so they survive reloads (PRD L3.2).
 */
import { storage } from "@/core/storage/services"
import type { EditSettings } from "@/shared/entities/edit-settings"
import { fnv1a } from "@/shared/entities/image-record"
import { parseLUT } from "@/core/render/helpers"
import type { ParsedLUT } from "@/core/render/types"
import { useAppStore } from "@/app/stores"
import { assertSize } from "@/shared/services/input-limits.service"
import { MAX_LUT_BYTES } from "@/app/config"

/** Parsed LUTs and their content hash, per project: the same file name can hold another look elsewhere. */
const cache = new Map<string, { lut: ParsedLUT; hash: string }>()

/**
 * The cache key of a project's LUT.
 * @param projectId - The project.
 * @param fileName - The stored file name.
 * @returns The key.
 */
const keyOf = (projectId: string | null, fileName: string): string => `${projectId ?? ""}/${fileName}`

/**
 * The content hash of a LUT, as recorded when it was applied to a photo.
 * @param fileName - The stored file name.
 * @returns The hash, or undefined when the LUT has not been loaded in this session.
 */
export function lutHashOf(fileName: string): string | undefined {
  return cache.get(keyOf(useAppStore.getState().catalog.projectId, fileName))?.hash
}

/**
 * Re-imported under the same name with other content: every photo using that name gets the new hash, so its record
 * (and so its render signature and thumbnail) changes with the LUT.
 * @param fileName - The LUT file name.
 * @param hash - The new content hash.
 */
function refreshLutHash(fileName: string, hash: string): void {
  useAppStore.setState(s => {
    for (const img of s.catalog.images) {
      const lut = img.editSettings.lut
      if (lut?.fileName === fileName && lut.hash !== hash) lut.hash = hash
    }
  })
}

/**
 * Validates, parses and stores a LUT file in the project.
 * @param file - The .cube or .3dl file.
 * @returns The stored file name.
 */
export async function importLutFile(file: File): Promise<string> {
  assertSize(file.size, MAX_LUT_BYTES, "LUT file")
  const text = await file.text()
  const parsed = parseLUT(file.name, text) // throws on invalid files
  const projectId = useAppStore.getState().catalog.projectId
  if (projectId) {
    await storage.writeAsset(projectId, "masks", `lut-${file.name}`, new Blob([text]))
  }
  const hash = fnv1a(text)
  cache.set(keyOf(projectId, file.name), { lut: parsed, hash })
  if (useAppStore.getState().catalog.projectId !== projectId) return file.name // another project was opened meanwhile
  refreshLutHash(file.name, hash)
  useAppStore.getState().catalog.addLut(file.name)
  return file.name
}

/**
 * A project LUT, parsed once and cached.
 * @param fileName - The stored file name.
 * @param projectId - The project it belongs to.
 * @returns The LUT, or null when missing.
 */
async function getLut(fileName: string, projectId: string | null): Promise<ParsedLUT | null> {
  const cached = cache.get(keyOf(projectId, fileName))
  if (cached) return cached.lut
  if (!projectId) return null
  const blob = await storage.readAsset(projectId, "masks", `lut-${fileName}`)
  if (!blob) return null
  try {
    const text = await blob.text()
    const lut = parseLUT(fileName, text)
    cache.set(keyOf(projectId, fileName), { lut, hash: fnv1a(text) })
    return lut
  } catch {
    return null
  }
}

/**
 * The LUT the settings use, if it is enabled.
 * @param settings - The develop settings.
 * @param projectId - The project they belong to (the open one by default).
 * @returns The LUT, or null.
 */
export async function getLutForSettings(
  settings: EditSettings,
  projectId = useAppStore.getState().catalog.projectId
): Promise<ParsedLUT | null> {
  if (!settings.lut.enabled || !settings.lut.fileName) return null
  return getLut(settings.lut.fileName, projectId)
}
