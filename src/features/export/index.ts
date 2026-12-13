/** Export the selection (opened from Library and Develop). */
import { lazy } from "react"
import type { ModalEntry } from "@/app/stores"

/**
 * Loads the page chunk.
 * @returns The module.
 */
const load = () => import("./pages/ExportPage").then(m => ({ default: m.ExportDialog }))

export const modal: ModalEntry = { id: "export", page: lazy(load), preload: load, keepMounted: true }

/** Startup hooks: keep an interrupted batch's finished files, and offer to resume it (ADR-0026). */
export { pendingExportJobId } from "./services/export-checkpoint.service"

/**
 * Offers to resume an interrupted batch; the resume code (export engine) loads only when there is one.
 * @returns A promise that resolves once the offer is armed.
 */
export const watchExportResume = (): Promise<void> =>
  import("./services/export-resume.service").then(m => m.watchExportResume())

/**
 * Plans an MCP export: where each file would land and whether something is there already. The export engine loads on
 * the first call.
 * @param images - The photos to export.
 * @param params - The call's validated params.
 * @returns The plan.
 */
export const planBridgeExport = (
  images: import("@/shared/entities/image-record").ImageRecord[],
  params: import("@/shared/entities/mcp-bridge").McpExportParams
): Promise<import("./types/export-bridge.types").BridgeExportPlan> =>
  import("./services/export-bridge.service").then(m => m.planBridgeExport(images, params))

/**
 * Runs an MCP export into the project folder (no picker).
 * @param images - The photos to export.
 * @param params - The call's validated params.
 * @returns What was written and what failed.
 */
export const runBridgeExport = (
  images: import("@/shared/entities/image-record").ImageRecord[],
  params: import("@/shared/entities/mcp-bridge").McpExportParams
): Promise<import("./types/export-bridge.types").BridgeExportSummary> =>
  import("./services/export-bridge.service").then(m => m.runBridgeExport(images, params))
