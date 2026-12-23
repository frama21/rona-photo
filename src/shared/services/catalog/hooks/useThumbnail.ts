/**
 * Resolves the object URL for an image's thumbnail — and keeps it in step with
 * Develop. Takes the whole record (not just an id) so it can derive the render
 * signature and enqueue a regeneration when the stored thumbnail is behind an
 * edit. Grid, filmstrip and compare all go through here, so they stay in sync.
 */

import { useEffect, useRef, useState } from "react"
import { storage } from "@/core/storage/services"
import { displayThumbName, renderSignature, SOURCE_SIG, type ImageRecord } from "@/core/entities/image-record"
import { requestThumbnail, releaseThumbnail, isThumbnailCurrent } from "../../processing"
import { useAppStore } from "@/app/stores"
import type { DisplaySize } from "@/shared/services/catalog/types"

/**
 * The object URL of a photo's thumbnail at a size, reloaded when a newer generation lands; requests a regeneration while mounted.
 * @param image - The photo.
 * @param size - The thumbnail size.
 * @returns The URL, or null while loading.
 */
export function useThumbnail(image: ImageRecord, size: DisplaySize): string | null {
  const projectId = useAppStore(s => s.catalog.projectId)
  // Primitive selector: only this image's cell re-renders when ITS generation
  // lands — an unrelated image's regen leaves this string untouched.
  const onDiskSig = useAppStore(s => s.catalog.thumbSigs[image.id])
  const [url, setUrl] = useState<string | null>(null)
  /** What `url` belongs to: another photo or size must not show it, a newer generation of the same one may keep it. */
  const shownFor = useRef({ id: image.id, size })

  const desiredSig = renderSignature(image)
  const resolvedSig = onDiskSig ?? SOURCE_SIG

  // Resolve whatever generation is on disk now, and again whenever that file is written: a rebuilt project gets its
  // files under the generation the cells already ask for, so nothing else would tell them. Showing the old generation
  // until the new one is ready means a tile never goes blank while the regenerator (or the warm-up after an import)
  // swaps generations under it.
  useEffect(() => {
    let cancelled = false
    if (shownFor.current.id !== image.id || shownFor.current.size !== size) {
      shownFor.current = { id: image.id, size }
      setUrl(null) // another photo (a recycled cell) or size: never show the previous one's picture
    }
    if (!projectId) return
    const fileName = displayThumbName(image.id, resolvedSig)
    /** Shows the file as it is on disk now, if it is there. */
    const load = () => {
      void storage.assetUrl(projectId, "thumbnails", fileName, size).then(resolved => {
        if (!cancelled && resolved) setUrl(resolved)
      })
    }
    load()
    const unwatch = storage.watchAsset(projectId, "thumbnails", fileName, size, load)
    return () => {
      cancelled = true
      unwatch()
    }
  }, [projectId, image.id, size, resolvedSig])

  // Enqueue a regeneration while this cell is on screen and its thumbnail is
  // behind the record (or a RAW still waits for its camera match); release (and
  // drop, if undrained) when it unmounts.
  useEffect(() => {
    if (isThumbnailCurrent(image, resolvedSig)) return
    requestThumbnail(image)
    return () => releaseThumbnail(image.id)
  }, [image, desiredSig, resolvedSig])

  return url
}
