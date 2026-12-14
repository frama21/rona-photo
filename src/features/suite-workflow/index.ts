/** Suite workflow: how NATA, RONA and KALA share one project folder (Settings > About). */
import { lazy } from "react"
import type { ModalEntry } from "@/app/stores"

/**
 * Loads the page chunk.
 * @returns The module.
 */
const load = () => import("./pages/SuiteWorkflowPage").then(m => ({ default: m.SuiteWorkflowDialog }))

export const modal: ModalEntry = { id: "suite-workflow", page: lazy(load), preload: load }
