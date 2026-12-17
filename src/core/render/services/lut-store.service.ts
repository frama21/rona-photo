/**
 * Imported LUT registry: parsed LUTs are cached in-memory and persisted as
 * raw text in project storage so they survive reloads (PRD L3.2).
 */
import { storage } from "@/core/storage/services"
import type { EditSettings } from "@/core/entities/edit-settings"
import { fnv1a } from "@/core/entities/image-record"
import { parseLUT } from "../helpers"
import type { ParsedLUT } from "@/core/render/types"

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
 * The content hash of a LUT already loaded or stored in this session.
 * @param projectId - The project it belongs to.
 * @param fileName - The stored file name.
 * @returns The hash, or undefined when it has not been loaded.
 */
export function cachedLutHash(projectId: string | null, fileName: string): string | undefined {
  return cache.get(keyOf(projectId, fileName))?.hash
}

/**
 * Parses a LUT and stores it in the project.
 * @param projectId - The project; null keeps it in memory only.
 * @param fileName - The file name, which also names the stored file.
 * @param text - The .cube or .3dl text.
 * @returns The content hash.
 * @throws {Error} When the text is not a valid LUT; nothing is stored then.
 */
export async function storeLut(projectId: string | null, fileName: string, text: string): Promise<string> {
  const lut = parseLUT(fileName, text)
  if (projectId) await storage.writeAsset(projectId, "masks", `lut-${fileName}`, new Blob([text]))
  const hash = fnv1a(text)
  cache.set(keyOf(projectId, fileName), { lut, hash })
  return hash
}

/**
 * A project LUT, parsed once and cached.
 * @param fileName - The stored file name.
 * @param projectId - The project it belongs to.
 * @returns The LUT, or null when missing.
 */
async function readLut(fileName: string, projectId: string | null): Promise<ParsedLUT | null> {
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
 * @param projectId - The project they belong to.
 * @returns The LUT, or null.
 */
export async function readLutForSettings(
  settings: EditSettings,
  projectId: string | null
): Promise<ParsedLUT | null> {
  if (!settings.lut.enabled || !settings.lut.fileName) return null
  return readLut(settings.lut.fileName, projectId)
}
