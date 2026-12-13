/**
 * Imported LUT registry: parsed LUTs are cached in-memory and persisted as
 * raw text in project storage so they survive reloads (PRD L3.2).
 */
import { storage } from "@/core/storage/services/storage.service"
import type { EditSettings } from "@/shared/entities/edit-settings"
import { fnv1a } from "@/shared/entities/image-record"
import { parseLUT } from "@/core/render/helpers/lut.helpers"
import type { ParsedLUT } from "@/core/render/types/lut.types"
import { useAppStore } from "@/app/stores"
import { assertSize } from "@/shared/services/input-limits.service"
import { MAX_LUT_BYTES } from "@/app/config/app.config"

const cache = new Map<string, ParsedLUT>()
/** Content hash per LUT file name (known once the file is imported or read back from storage). */
const hashes = new Map<string, string>()

/**
 * The content hash of a LUT, as recorded when it was applied to a photo.
 * @param fileName - The stored file name.
 * @returns The hash, or undefined when the LUT has not been loaded in this session.
 */
export function lutHashOf(fileName: string): string | undefined {
  return hashes.get(fileName)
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
  cache.set(file.name, parsed)
  const hash = fnv1a(text)
  hashes.set(file.name, hash)
  refreshLutHash(file.name, hash)
  useAppStore.getState().catalog.addLut(file.name)
  return file.name
}

/**
 * A project LUT, parsed once and cached.
 * @param fileName - The stored file name.
 * @returns The LUT, or null when missing.
 */
async function getLut(fileName: string): Promise<ParsedLUT | null> {
  const cached = cache.get(fileName)
  if (cached) return cached
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return null
  const blob = await storage.readAsset(projectId, "masks", `lut-${fileName}`)
  if (!blob) return null
  try {
    const text = await blob.text()
    const parsed = parseLUT(fileName, text)
    cache.set(fileName, parsed)
    hashes.set(fileName, fnv1a(text))
    return parsed
  } catch {
    return null
  }
}

/**
 * The LUT the settings use, if it is enabled.
 * @param settings - The develop settings.
 * @returns The LUT, or null.
 */
export async function getLutForSettings(settings: EditSettings): Promise<ParsedLUT | null> {
  if (!settings.lut.enabled || !settings.lut.fileName) return null
  return getLut(settings.lut.fileName)
}
