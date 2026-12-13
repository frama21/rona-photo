/** Settings (UID §14.4): one dialog, sections chosen with `openModal("settings", { section })`. */
import { lazy } from "react"
import type { ModalEntry } from "@/app/stores"

/**
 * Loads the page chunk.
 * @returns The module.
 */
const load = () => import("./pages/SettingsPage").then(m => ({ default: m.SettingsDialog }))

export const modal: ModalEntry = { id: "settings", page: lazy(load), preload: load, keepMounted: true }
