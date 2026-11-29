/** Export the selection (opened from Library and Develop). */
import { lazy } from "react"
import type { ModalEntry } from "@/app/stores"

/**
 * Loads the page chunk.
 * @returns The module.
 */
const load = () => import("./page").then(m => ({ default: m.ExportDialog }))

export const modal: ModalEntry = { id: "export", page: lazy(load), preload: load, keepMounted: true }

/** Startup hooks: keep an interrupted batch's finished files, and offer to resume it (ADR-0026). */
export { pendingExportJobId } from "./services/export-checkpoint.service"

/**
 * Offers to resume an interrupted batch; the resume code (export engine) loads only when there is one.
 * @returns A promise that resolves once the offer is armed.
 */
export const watchExportResume = (): Promise<void> =>
  import("./services/export-resume.service").then(m => m.watchExportResume())
