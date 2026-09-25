/**
 * Resolves the object URL for an image's thumbnail — and keeps it in step with
 * Develop. Takes the whole record (not just an id) so it can derive the render
 * signature and enqueue a regeneration when the stored thumbnail is behind an
 * edit. Grid, filmstrip and compare all go through here, so they stay in sync.
 */
import { useEffect, useState } from "react"
import { storage } from "@/core/storage/services/storage.service"
import { displayThumbName, renderSignature, SOURCE_SIG, type ImageRecord } from "@/shared/entities/image-record"
import { requestThumbnail, releaseThumbnail } from "../../processing"
import { useAppStore } from "@/app/stores"

/** Display sizes only — the 'preview' asset is the editor source, never shown here. */
type DisplaySize = "sm" | "md" | "lg"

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

  const desiredSig = renderSignature(image)
  const resolvedSig = onDiskSig ?? SOURCE_SIG

  // Resolve whatever generation is on disk now (shows the old one until the new
  // one is ready — no blank, no flicker).
  useEffect(() => {
    let cancelled = false
    setUrl(null)
    if (!projectId) return
    const fileName = displayThumbName(image.id, resolvedSig)
    storage.assetUrl(projectId, "thumbnails", fileName, size).then(resolved => {
      if (!cancelled) setUrl(resolved)
    })
    return () => {
      cancelled = true
    }
  }, [projectId, image.id, size, resolvedSig])

  // Enqueue a regeneration while this cell is on screen and its thumbnail is
  // behind the record; release (and drop, if undrained) when it unmounts.
  useEffect(() => {
    if (desiredSig === resolvedSig) return
    requestThumbnail(image)
    return () => releaseThumbnail(image.id)
  }, [image, desiredSig, resolvedSig])

  return url
}
