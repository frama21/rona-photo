import type { EditSettings } from "@/shared/entities/edit-settings/index"
import { AUTO_PARAMS } from "@/features/develop/components/edit-panel/constants/light-panel.constants"
import { snap } from "@/shared/helpers/slider-model.helpers"
import { useAppStore } from "@/app/stores/index"
import { useEditorStore } from "@/features/develop/stores/editor.store"

/**
 * Cuts an Auto result down to AUTO_PARAMS (the heuristic and the model also estimate white balance) and snaps each
 * value to its slider's range and step, so Auto never leaves a value like -0.087 that reads "0" yet shows a reset.
 * @param settings - The Auto estimate.
 * @returns The values Auto may set.
 */
export function toAutoSettings(settings: Partial<EditSettings>): Partial<EditSettings> {
  const out: Record<string, number> = {}
  for (const [key, meta] of Object.entries(AUTO_PARAMS)) {
    const value = (settings as Record<string, unknown>)[key]
    const snapped = typeof value === "number" ? snap(value, meta) : null
    if (snapped !== null) out[key] = snapped
  }
  return out as Partial<EditSettings>
}

/**
 * The photo being edited (or the active one).
 * @returns Its id, or null.
 */
export function activeImageId(): string | null {
  const s = useAppStore.getState()
  return useEditorStore.getState().editingImageId ?? s.catalog.activeImageId
}

/**
 * Resolves null when a promise takes longer than `ms`.
 * @param promise - The promise.
 * @param ms - The time limit.
 * @returns The result, or null on timeout.
 */
export const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([promise, new Promise<null>(resolve => window.setTimeout(() => resolve(null), ms))])
