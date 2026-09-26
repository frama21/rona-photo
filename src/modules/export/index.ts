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
export { pendingExportJobId, watchExportResume } from "./services/export-resume.service"
