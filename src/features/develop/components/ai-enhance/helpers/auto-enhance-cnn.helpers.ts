/** Auto in the open editor: the engine's values (core/ai), glided onto the sliders. */

import { uuid } from "@/shared/helpers"
import { useAppStore } from "@/app/stores"
import { applyEdit } from "@/core/edit/helpers"
import { applyPartialSettings, type EditSettings } from "@/core/entities/edit-settings"
import { useEditorStore } from "../../../stores"
import type { EditorState } from "../../../types"
import { TWEEN_MS } from "@/features/develop/components/ai-enhance/constants"
import { prefersReducedMotion } from "@/shared/helpers"

export { blendAutoEnhance, decodeAutoEnhanceCNNOutput } from "@/core/ai/helpers"
export { computeAutoEnhanceCNN } from "@/core/ai/services"

/**
 * Glides the sliders from their current values to `target` over ~400ms (instant under reduced motion), then applies
 * it through `applyAutoEnhance`, so the whole Auto is ONE history entry and one undo step. The frames are live
 * `setAdjustment` previews; only the final apply commits.
 * When another photo opens meanwhile, the Auto is finished at once on the record of the photo it belongs to.
 * @param target - The Auto values.
 * @returns A promise that resolves once the values are applied.
 */
export function animateAutoEnhance(target: Partial<EditSettings>): Promise<void> {
  /**
   * The editor slice, read fresh each frame.
   * @returns The editor state and actions.
   */
  const editor = (): EditorState => useEditorStore.getState()
  const photoId = editor().editingImageId
  const keys = Object.keys(target) as (keyof EditSettings)[]
  const from: Partial<Record<keyof EditSettings, number>> = {}
  for (const key of keys) {
    const current = editor().editSettings[key]
    if (typeof current === "number") from[key] = current
  }
  const duration = prefersReducedMotion() ? 0 : TWEEN_MS

  return new Promise<void>(resolve => {
    const start = performance.now()
    /**
     * One animation frame: eases each slider toward its target, then applies the final values.
     * @param now - The frame timestamp.
     */
    const step = (now: number): void => {
      if (editor().editingImageId !== photoId) {
        useAppStore.setState(s => {
          const img = s.catalog.images.find(i => i.id === photoId)
          if (!img) return
          const editSettings = applyPartialSettings(img.editSettings, target)
          const stamp = { id: uuid(), at: new Date().toISOString() }
          Object.assign(img, applyEdit(img, { editSettings }, "Auto Enhance", stamp))
        })
        resolve()
        return
      }
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration)
      if (t >= 1) {
        editor().applyAutoEnhance(target)
        resolve()
        return
      }
      for (const key of keys) {
        const a = from[key]
        const b = target[key]
        if (typeof a === "number" && typeof b === "number") editor().setAdjustment(key, a + (b - a) * t)
      }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}
