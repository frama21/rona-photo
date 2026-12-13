/**
 * After a batch edit (Sync Settings, Paste, Match Exposure — anything that emits "images-changed"), brings every
 * target's thumbnail up to date right away, one photo at a time, with a per-photo status for the grid/filmstrip
 * badge and an overall operation in the status bar. The idle thumbnail queue alone can't: it only renders cells on
 * screen, and a RAW never opened in Develop has no preview to render from, so it stayed on its old thumbnail until
 * opened. Here that preview is decoded (and cached) first.
 */

import { on } from "@/shared/events"
import { useAppStore } from "@/app/stores"
import { storage } from "@/core/storage/services/storage.service"
import { evictEditBitmap, loadEditSource } from "./preview-loader.service"
import { previewAssetName } from "./preview-asset.service"
import { renderThumbnailNow } from "./thumbnail.service"
import { useSyncRefreshStore } from "../stores/sync-refresh.store"
import { SYNC_DONE_BADGE_MS } from "../constants/sync-refresh.constants"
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
  // ponytail: always evicts; if the photo is open in Develop it just re-reads the cached preview on next use.
  evictEditBitmap(id)
  return source !== null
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
    let ok = false
    try {
      // Re-read the record after the preview: the first PV2 decode can add its as-shot white.
      if (await ensurePreview(id)) {
        const image = useAppStore.getState().catalog.images.find(i => i.id === id)
        ok = image ? await renderThumbnailNow(image) : false
      }
    } catch {
      ok = false
    }
    mark([id], ok ? "done" : "failed")
    if (ok) {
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

on("images-changed", ({ ids }) => {
  const fresh = ids.filter(id => !queue.includes(id))
  if (fresh.length === 0) return
  queue.push(...fresh)
  useSyncRefreshStore.getState().set(fresh, "pending")
  if (!running) void drain()
})
