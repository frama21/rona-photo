import { HISTORY_LIMIT } from "@/app/config/app.config"
import { deepClone } from "@/core/helpers"
import type { ImageRecord } from "@/shared/entities/image-record"
import { uuid } from "@/shared/helpers/uuid.helpers"

/**
 * Records a batch edit as a history step on a target (after its settings changed), so Develop's undo on that photo
 * steps back over exactly the batch edit. Mirrors the editor's commitHistory: truncate the redo branch, then push.
 * @param img - The target (immer draft).
 * @param label - The history label.
 */
export function pushHistory(img: ImageRecord, label: string): void {
  img.history = img.history.slice(0, img.historyIndex + 1)
  img.history.push({
    id: uuid(),
    label,
    at: new Date().toISOString(),
    settings: deepClone(img.editSettings),
    masks: deepClone(img.masks)
  })
  if (img.history.length > HISTORY_LIMIT) img.history = img.history.slice(img.history.length - HISTORY_LIMIT)
  img.historyIndex = img.history.length - 1
}
