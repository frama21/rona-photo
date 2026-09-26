/**
 * Imported LUT registry: parsed LUTs are cached in-memory and persisted as
 * raw text in project storage so they survive reloads (PRD L3.2).
 */
import { storage } from "@/core/storage/services/storage.service"
import type { EditSettings } from "@/shared/entities/edit-settings"
import { parseLUT } from "@/core/render/helpers/lut.helper"
import type { ParsedLUT } from "@/core/render/types/lut.types"
import { useAppStore } from "@/app/stores"
import { assertSize } from "@/shared/services/input-limits.service"
import { MAX_LUT_BYTES } from "@/app/config/app.config"

const cache = new Map<string, ParsedLUT>()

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
    const parsed = parseLUT(fileName, await blob.text())
    cache.set(fileName, parsed)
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
