/** The app's LUTs: core's LUT registry (core/render) with the open project and the catalog's LUT list. */
import type { EditSettings } from "@/core/entities/edit-settings"
import { cachedLutHash, readLutForSettings, storeLut } from "@/core/render/services"
import type { ParsedLUT } from "@/core/render/types"
import { useAppStore } from "@/app/stores"
import { assertSize } from "@/shared/services/input-limits.service"
import { MAX_LUT_BYTES } from "@/app/config"

/**
 * The content hash of a LUT, as recorded when it was applied to a photo.
 * @param fileName - The stored file name.
 * @returns The hash, or undefined when the LUT has not been loaded in this session.
 */
export function lutHashOf(fileName: string): string | undefined {
  return cachedLutHash(useAppStore.getState().catalog.projectId, fileName)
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
  const projectId = useAppStore.getState().catalog.projectId
  const hash = await storeLut(projectId, file.name, text) // throws on invalid files
  if (useAppStore.getState().catalog.projectId !== projectId) return file.name // another project was opened meanwhile
  refreshLutHash(file.name, hash)
  useAppStore.getState().catalog.addLut(file.name)
  return file.name
}

/**
 * The LUT the settings use, if it is enabled.
 * @param settings - The develop settings.
 * @param projectId - The project they belong to (the open one by default).
 * @returns The LUT, or null.
 */
export function getLutForSettings(
  settings: EditSettings,
  projectId = useAppStore.getState().catalog.projectId
): Promise<ParsedLUT | null> {
  return readLutForSettings(settings, projectId)
}
