/** Copy diagnostics (SRS-FTR-040). */
import { lazy } from "react"
import type { ModalEntry } from "@/app/stores"

/**
 * Loads the page chunk.
 * @returns The module.
 */
const load = () => import("./page").then(m => ({ default: m.DiagnosticsDialog }))

export const modal: ModalEntry = { id: "diagnostics", page: lazy(load), preload: load }
