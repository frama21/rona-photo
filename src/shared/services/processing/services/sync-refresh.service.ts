/**
 * After a batch edit (Sync Settings, Paste, Match Exposure — anything that emits "images-changed"), brings every
 * target's thumbnail up to date right away, one photo at a time, with a per-photo status for the grid/filmstrip
 * badge and an overall operation in the status bar. The idle thumbnail queue alone can't: it only renders cells on
 * screen, and a RAW never opened in Develop has no preview to render from, so it stayed on its old thumbnail until
 * opened. Here that preview is decoded (and cached) first.
 */

import { on } from "@/shared/events"
import { useAppStore } from "@/app/stores"
import { storage } from "@/core/storage/services"
import { evictEditBitmap, loadEditSource } from "./preview-loader.service"
import { previewAssetName } from "./preview-asset.service"
import { renderThumbnailNow } from "./thumbnail.service"
import { useSyncRefreshStore } from "../stores"
import { SYNC_DONE_BADGE_MS } from "../constants"
import { t } from "@/shared/i18n"

const queue: string[] = []
let running = false

/**
 * Makes sure the photo has the preview its thumbnail renders from, decoding the original when it doesn't.
 * @param id - The photo id.
 * @returns True when a preview is available.
 */
async function ensurePreview(id: string): Promise<boolean> {
  const { projectId, images } = useAppStore.getState().catalog
  const image = images.find(i => i.id === id)
  if (!projectId || !image) return false
  if (await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")) return true
  const source = await loadEditSource(image) // decodes and caches the preview
  // ponytail: always evicts; a photo open in Develop keeps its bitmap (the viewer holds it) and re-reads the cache later.
  evictEditBitmap(id)
  return source !== null
}

/**
 * Renders one photo's thumbnail from an up-to-date preview. Never throws.
 * @param id - The photo id.
 * @returns True when the thumbnail was rendered.
 */
async function refreshThumbnail(id: string): Promise<boolean> {
  try {
    if (!(await ensurePreview(id))) return false
    // Re-read the record after the preview: the first PV2 decode can add its as-shot white.
    const image = useAppStore.getState().catalog.images.find(i => i.id === id)
    return image ? await renderThumbnailNow(image) : false
  } catch {
    return false
  }
}

/**
 * The badge a finished refresh leaves on the photo.
 * @param ok - Whether the thumbnail was rendered.
 * @returns "done" or "failed".
 */
function outcomeStatus(ok: boolean): "done" | "failed" {
  return ok ? "done" : "failed"
}

/** Drains the queue one photo at a time, reporting progress. */
async function drain(): Promise<void> {
  running = true
  const opId = `sync-refresh-${Date.now()}`
  const status = useAppStore.getState().status
  const mark = useSyncRefreshStore.getState().set
  let done = 0
  status.startOperation(opId, t("operation.syncing", { count: queue.length }))
  let id: string | undefined
  while ((id = queue.shift())) {
    mark([id], "working")
    const { projectId } = useAppStore.getState().catalog
    const ok = await refreshThumbnail(id)
    const switched = useAppStore.getState().catalog.projectId !== projectId
    mark([id], switched ? null : outcomeStatus(ok))
    if (ok && !switched) {
      const doneId = id
      setTimeout(() => {
        if (useSyncRefreshStore.getState().status[doneId] === "done") mark([doneId], null)
      }, SYNC_DONE_BADGE_MS)
    }
    done++
    const total = done + queue.length
    status.updateOperation(opId, Math.round((done / total) * 100), `Applying sync ${done}/${total}…`)
  }
  status.completeOperation(opId)
  running = false
}

/** Drops the photos still waiting (call on project close); the one being rendered ends by itself, unreported. */
export function stopSyncRefresh(): void {
  useSyncRefreshStore.getState().set(queue.splice(0), null)
}

on("images-changed", ({ ids }) => {
  const fresh = ids.filter(id => !queue.includes(id))
  if (fresh.length === 0) return
  queue.push(...fresh)
  useSyncRefreshStore.getState().set(fresh, "pending")
  if (!running) void drain()
})
