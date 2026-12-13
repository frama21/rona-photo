/**
 * Keeps every thumbnail in step with its record (ADR-0048). Subscribes to the catalog's images, collects the records
 * whose reference changed, and after a quiet period enqueues each one whose render signature differs from the
 * generation on disk — mounted or not. One mechanism covers Develop sliders and commits, undo/redo, reset, presets,
 * Auto, paste/sync, MCP edits and a reopened project. The thumbnail queue does the rendering: one at a time, idle,
 * never during an import/export, with retries.
 */

import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/shared/entities/image-record"
import { requestThumbnail } from "./thumbnail.service"
import { FRESHNESS_DEBOUNCE_MS } from "../constants/thumbnail-freshness.constants"

const dirty = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
let unsubscribe: (() => void) | undefined

/**
 * Whether a photo can have a rendered thumbnail at all.
 * @param image - The photo.
 * @returns True when it can.
 */
const renderable = (image: ImageRecord): boolean => !image.missing && !image.unsupported && !image.enhanced

/** Enqueues the collected photos (requestThumbnail ignores the ones already current). */
function flush(): void {
  timer = undefined
  const { images } = useAppStore.getState().catalog
  const ids = new Set(dirty)
  dirty.clear()
  for (const image of images) if (ids.has(image.id) && renderable(image)) requestThumbnail(image, true)
}

/**
 * Enqueues every photo of the open project whose thumbnail is behind its record, now (a rebuilt project's edited photos).
 */
export function requestStaleThumbnails(): void {
  for (const image of useAppStore.getState().catalog.images) if (renderable(image)) requestThumbnail(image, true)
}

/**
 * Starts watching the catalog (idempotent).
 */
export function startThumbnailFreshness(): void {
  if (unsubscribe) return
  unsubscribe = useAppStore.subscribe((state, prev) => {
    const next = state.catalog.images
    if (next === prev.catalog.images) return
    const before = new Map(prev.catalog.images.map(i => [i.id, i]))
    for (const image of next) if (before.get(image.id) !== image) dirty.add(image.id)
    if (dirty.size === 0) return
    clearTimeout(timer)
    timer = setTimeout(flush, FRESHNESS_DEBOUNCE_MS)
  })
}

/** Drops pending work on a project switch but keeps watching: the next project's records arrive through the store. */
export function resetThumbnailFreshness(): void {
  clearTimeout(timer)
  timer = undefined
  dirty.clear()
}
