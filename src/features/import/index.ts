/** Import photos into the open project (opened from Welcome and Library). */
import { lazy } from "react"
import type { ModalEntry } from "@/app/stores"

/**
 * Loads the page chunk.
 * @returns The module.
 */
const load = () => import("./pages/ImportPage").then(m => ({ default: m.ImportDialog }))

export const modal: ModalEntry = { id: "import", page: lazy(load), preload: load, keepMounted: true }
