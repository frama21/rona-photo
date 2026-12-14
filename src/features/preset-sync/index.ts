/** Sync settings from the active photo to the selection (Develop filmstrip). */
import { lazy } from "react"
import type { ModalEntry } from "@/app/stores"

/**
 * Loads the page chunk.
 * @returns The module.
 */
const load = () => import("./pages/PresetSyncPage").then(m => ({ default: m.SyncSettingsDialog }))

export const modal: ModalEntry = { id: "preset-sync", page: lazy(load), preload: load }
