import { type ImageRecord, renderSignature } from "@/shared/entities/image-record/index"
import { tileCache } from "../services/preset-tiles.service"
import type { Look } from "@/features/develop/components/presets/types/preset-gallery.types"
import * as React from "react"
import { applyPartialSettings } from "@/shared/entities/edit-settings/index"
import { renderSettingsPreview } from "@/shared/services/catalog/index"
import {
  TILE_PX,
  TILE_CACHE_MAX,
  REFRESH_DEBOUNCE_MS
} from "@/features/develop/components/presets/constants/preset-gallery.constants"

/**
 * Renders the photo with each preset, one at a time in strip order, so the shared preview renderer never builds a
 * backlog; a new photo, folder or edit abandons the walk. Cached tiles show at once.
 * ponytail: strip order, not visibility order — prioritise visible tiles (IntersectionObserver) if folders ever hold
 * hundreds of presets.
 * @param image - The photo.
 * @param presets - The looks in the strip.
 * @param namespace - What kind of look the strip holds (`preset`, `profile`, `lut`), so tiles of different kinds never share
 * a cache entry.
 * @returns Preview URL per look id.
 */
export function usePresetPreviews(
  image: ImageRecord,
  presets: Look[],
  namespace = "preset"
): Record<string, string> {
  const [urls, setUrls] = React.useState<Record<string, string>>({})
  const firstRun = React.useRef(true)

  React.useEffect(() => {
    const sig = renderSignature(image)
    /**
     * Cache key for a preset preview of this photo and edit state.
     * @param p - The look.
     * @returns The key.
     */
    const keyOf = (p: Look): string => `${namespace}:${image.id}:${p.id}:${sig}`
    const cached: Record<string, string> = {}
    for (const p of presets) {
      const url = tileCache.get(keyOf(p))
      if (url) cached[p.id] = url
    }
    setUrls(prev => ({ ...prev, ...cached }))

    let cancelled = false
    const abort = new AbortController()
    const timer = window.setTimeout(
      async () => {
        for (const p of presets) {
          if (cancelled) return
          const key = keyOf(p)
          if (tileCache.has(key)) continue
          const merged = applyPartialSettings(image.editSettings, p.settings)
          const url = await renderSettingsPreview(image, merged, image.masks, TILE_PX, abort.signal)
          if (cancelled) return
          if (!url) continue
          tileCache.set(key, url)
          if (tileCache.size > TILE_CACHE_MAX) tileCache.delete(tileCache.keys().next().value as string)
          setUrls(prev => ({ ...prev, [p.id]: url }))
        }
      },
      firstRun.current ? 0 : REFRESH_DEBOUNCE_MS
    )
    firstRun.current = false
    return () => {
      cancelled = true
      abort.abort() // a newer edit or photo: the tile being rendered is not needed any more
      window.clearTimeout(timer)
    }
  }, [image, presets, namespace])

  return urls
}
