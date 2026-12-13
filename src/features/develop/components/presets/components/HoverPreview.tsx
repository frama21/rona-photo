/** Desktop hover preview (presets, profiles): the open photo rendered with the hovered look, in a fixed 3:2 box. */

import * as React from "react"
import { applyPartialSettings } from "@/shared/entities/edit-settings"
import { renderSignature, type ImageRecord } from "@/shared/entities/image-record"
import { renderSettingsPreview } from "@/shared/services/catalog"
import { PreviewPane } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { Look } from "@/features/develop/components/presets/types/preset-gallery.types"

export function HoverPreview({
  image,
  hovered,
  idleText
}: Readonly<{
  image: ImageRecord
  hovered: Look | null
  /** Said in the box while nothing is hovered (design-system PreviewPane). */
  idleText: string
}>): React.JSX.Element {
  const t = useT()
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const previewCache = React.useRef(new Map<string, string>())

  React.useEffect(() => {
    if (!hovered) {
      setPreviewUrl(null)
      return
    }
    const key = `hover:${image.id}:${hovered.id}:${renderSignature(image)}`
    const cached = previewCache.current.get(key)
    if (cached) {
      setPreviewUrl(cached)
      return
    }
    let cancelled = false
    const abort = new AbortController()
    setPreviewUrl(null)
    const merged = applyPartialSettings(image.editSettings, hovered.settings)
    void renderSettingsPreview(image, merged, image.masks, undefined, abort.signal).then(url => {
      if (cancelled || !url) return
      previewCache.current.set(key, url)
      setPreviewUrl(url)
    })
    return () => {
      cancelled = true
      abort.abort() // the pointer moved on: a render still waiting for its turn is dropped, so hovering never piles up
    }
  }, [hovered, image])

  return (
    <PreviewPane
      url={previewUrl}
      message={hovered ? t("history.history-panel.rendering-preview") : idleText}
      caption={hovered?.name}
    />
  )
}
