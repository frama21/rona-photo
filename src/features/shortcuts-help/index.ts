/** Keyboard shortcuts reference (desktop). */
import { lazy } from "react"
import type { ModalEntry } from "@/app/stores"

/**
 * Loads the page chunk.
 * @returns The module.
 */
const load = () => import("./pages/ShortcutsHelpPage").then(m => ({ default: m.ShortcutsHelpDialog }))

export const modal: ModalEntry = { id: "shortcuts-help", page: lazy(load), preload: load }
