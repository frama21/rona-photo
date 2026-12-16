/** Watermark logos for export (PRD L5): kept as a project asset, or for this session when no project is open. */
import { storage } from "@/core/storage/services"
import { uuid } from "@/shared/helpers"
import type { ExportSettings } from "@/shared/entities/preset"
import { useAppStore } from "@/app/stores"
import { WATERMARK_ASSET_KIND } from "../constants"

/** Session fallback when no project is open (logo can't be persisted then). */
const sessionWatermarks = new Map<string, Blob>()

/**
 * Stores an uploaded logo and returns the ref to keep in WatermarkSettings.
 * @param file - The logo image.
 * @returns The logo's reference.
 */
export async function saveWatermarkImage(file: Blob): Promise<string> {
  const ref = `watermark-${uuid()}.png`
  const projectId = useAppStore.getState().catalog.projectId
  if (projectId) {
    await storage.writeAsset(projectId, WATERMARK_ASSET_KIND, ref, file)
  } else {
    sessionWatermarks.set(ref, file)
  }
  return ref
}

/**
 * Loads a watermark logo from this session or the project.
 * @param ref - The logo's reference.
 * @param projectId - The project (the open one by default).
 * @returns The logo, or null.
 */
async function loadWatermarkImage(
  ref: string,
  projectId = useAppStore.getState().catalog.projectId
): Promise<Blob | null> {
  const session = sessionWatermarks.get(ref)
  if (session) return session
  if (!projectId) return null
  return storage.readAsset(projectId, WATERMARK_ASSET_KIND, ref)
}

/**
 * Object URL for previewing the chosen logo in the export dialog.
 * @param ref - The logo's reference.
 * @returns The URL, or null.
 */
export async function watermarkImageUrl(ref: string): Promise<string | null> {
  const blob = await loadWatermarkImage(ref)
  return blob ? URL.createObjectURL(blob) : null
}

/**
 * The chosen logo itself, for the watermark preview (the preview draws it with the export's own code).
 * @param ref - The logo's reference.
 * @returns The logo, or null.
 */
export async function watermarkLogo(ref: string): Promise<Blob | null> {
  return loadWatermarkImage(ref)
}

/**
 * The logo of an enabled image watermark.
 * @param wm - The watermark settings.
 * @param projectId - The project the export belongs to.
 * @returns The logo, or null.
 */
export async function loadWatermarkBlob(wm: ExportSettings["watermark"], projectId: string): Promise<Blob | null> {
  if (!wm.enabled || (wm.kind ?? "text") !== "image" || !wm.imageRef) return null
  return loadWatermarkImage(wm.imageRef, projectId)
}
