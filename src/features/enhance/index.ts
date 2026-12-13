/** AI Enhancement for the chosen photos (`openModal("enhance", { imageIds })`). */
import { lazy } from "react"
import type { ModalEntry } from "@/app/stores"

/**
 * Loads the page chunk.
 * @returns The module.
 */
const load = () => import("./pages/EnhancePage").then(m => ({ default: m.EnhancementDialog }))

export const modal: ModalEntry = { id: "enhance", page: lazy(load), preload: load, keepMounted: true }
