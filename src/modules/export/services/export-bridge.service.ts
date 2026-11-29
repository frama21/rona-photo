/**
 * Export for the MCP bridge: the same pipeline as the Export dialog, aimed at the project folder with no picker.
 * `next_to_original` lands beside each photo (named `<original>-edit`), `folder` in a folder inside the project.
 */
import { getFileFromPath } from "@/core/storage/helpers/filesystem-api.helper"
import { getProjectDirHandle } from "@/shared/services/catalog"
import { useAppStore } from "@/app/stores"
import { mergeSettings } from "@/modules/export/helpers/export-form.helper"
import type { ExportSettings } from "@/shared/entities/preset"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { McpExportParams } from "@/shared/entities/mcp-bridge"
import type { BridgeExportPlan, BridgeExportSummary } from "@/modules/export/types/export-bridge.types"
import type { ExportDestination } from "@/modules/export/types/export.types"
import { buildFileName, exportImages } from "./export.service"

/** A call's problem the bridge reports to the caller as `INVALID` or `FAILED`. */
export class BridgeExportError extends Error {
  code: "INVALID" | "FAILED"

  /**
   * @param code - The bridge error code.
   * @param message - What went wrong.
   */
  constructor(code: "INVALID" | "FAILED", message: string) {
    super(message)
    this.name = "BridgeExportError"
    this.code = code
  }
}

/**
 * The project folder, or why a folder export cannot run.
 * @returns The folder handle.
 */
function projectRoot(): FileSystemDirectoryHandle {
  const id = useAppStore.getState().catalog.projectId
  const root = id ? getProjectDirHandle(id) : null
  if (!root) throw new BridgeExportError("INVALID", "Export needs a project that is bound to a folder on disk")
  return root
}

/**
 * The export settings of a call, over the app's defaults.
 * @param p - The call's params.
 * @returns Complete export settings.
 */
function settingsFor(p: McpExportParams): ExportSettings {
  const settings = mergeSettings(useAppStore.getState().ui.defaultExportQuality, {
    format: p.format,
    // A new name beside the original: the original is never the default target.
    namingTemplate: p.target === "folder" ? "{OriginalName}" : "{OriginalName}-edit"
  })
  if (p.quality !== undefined) settings.quality = p.quality
  if (p.longEdge !== undefined) {
    settings.resizeMode = "long-edge"
    settings.resizeValue = p.longEdge
  }
  return settings
}

/**
 * Where each photo's file would land, and whether something is there already.
 * @param images - The photos.
 * @param p - The call's params.
 * @returns The plan.
 */
export async function planBridgeExport(images: ImageRecord[], p: McpExportParams): Promise<BridgeExportPlan> {
  const root = projectRoot()
  const settings = settingsFor(p)
  const files = await Promise.all(
    images.map(async (img, i) => {
      const name = buildFileName(settings.namingTemplate, img, i + 1, settings.format)
      const parent = img.relativePath.split("/").slice(0, -1).join("/")
      const dir = p.target === "folder" ? (p.folder ?? "") : parent
      const path = dir ? `${dir}/${name}` : name
      return { imageId: img.id, path, exists: (await getFileFromPath(root, path)) !== null }
    })
  )
  return { files, folder: p.target === "folder" ? (p.folder ?? "") : "" }
}

/**
 * Opens (creating) a folder inside the project.
 * @param root - The project folder.
 * @param path - A relative path.
 * @returns The folder.
 */
async function openFolder(root: FileSystemDirectoryHandle, path: string): Promise<FileSystemDirectoryHandle> {
  let dir = root
  for (const seg of path.split("/")) dir = await dir.getDirectoryHandle(seg, { create: true })
  return dir
}

/**
 * Exports the photos and says what was written.
 * @param images - The photos.
 * @param p - The call's params.
 * @returns How many were written, what failed, and the paths written.
 */
export async function runBridgeExport(images: ImageRecord[], p: McpExportParams): Promise<BridgeExportSummary> {
  const root = projectRoot()
  const plan = await planBridgeExport(images, p)
  const destination: ExportDestination =
    p.target === "folder"
      ? { kind: "folder", directory: await openFolder(root, p.folder ?? "") }
      : { kind: "source" }
  const result = await exportImages(images, settingsFor(p), destination)
  const failedIds = new Set(result.failed.map(f => f.imageId))
  const pathOf = new Map(plan.files.map(f => [f.imageId, f.path]))
  return {
    exported: result.exported,
    failed: result.failed.map(f => ({ path: pathOf.get(f.imageId) ?? f.fileName, reason: f.reason })),
    cancelled: result.cancelled,
    files: result.cancelled ? [] : plan.files.filter(f => !failedIds.has(f.imageId)).map(f => f.path)
  }
}
