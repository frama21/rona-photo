/**
 * Imported LUT registry: parsed LUTs are cached in-memory and persisted as
 * raw text in project storage so they survive reloads (PRD L3.2).
 */
import { storage } from "@shared/api/storage"
import type { EditSettings } from "@engine/domain/edit-settings"
import { parseLUT, type ParsedLUT } from "@engine/render/lut"
import { useAppStore } from "@shared/store"
import { assertSize } from "@shared/lib/input-limits"
import { MAX_LUT_BYTES } from "@shared/config/constants"

const cache = new Map<string, ParsedLUT>()

export async function importLutFile(file: File): Promise<string> {
  assertSize(file.size, MAX_LUT_BYTES, "LUT file")
  const text = await file.text()
  const parsed = parseLUT(file.name, text) // throws on invalid files
  const projectId = useAppStore.getState().catalog.projectId
  if (projectId) {
    await storage.writeAsset(projectId, "masks", `lut-${file.name}`, new Blob([text]))
  }
  cache.set(file.name, parsed)
  return file.name
}

export async function getLut(fileName: string): Promise<ParsedLUT | null> {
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

export async function getLutForSettings(settings: EditSettings): Promise<ParsedLUT | null> {
  if (!settings.lut.enabled || !settings.lut.fileName) return null
  return getLut(settings.lut.fileName)
}
