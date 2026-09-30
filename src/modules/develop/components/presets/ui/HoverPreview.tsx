/** Desktop hover preview (presets, profiles): the open photo rendered with the hovered look, in a fixed 3:2 box. */

import * as React from "react"
import { applyPartialSettings } from "@/shared/entities/edit-settings"
import { renderSignature, type ImageRecord } from "@/shared/entities/image-record"
import { renderSettingsPreview } from "@/shared/services/catalog"
import { useT } from "@/shared/i18n"
import type { Look } from "@/modules/develop/components/presets/types/preset-gallery.types"

export function HoverPreview({
  image,
  hovered,
  idleText
}: Readonly<{
  image: ImageRecord
  hovered: Look | null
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
    <div className="border-b border-panel-border px-2 py-2">
      {/* Fixed-ratio box + overlaid caption: nothing here changes height on
          hover, so the list below never shifts under the cursor. */}
      <div className="relative flex aspect-3/2 w-full items-center justify-center overflow-hidden rounded bg-black/40">
        {previewUrl ? (
          <img src={previewUrl} alt="" className="h-full w-full object-contain" draggable={false} />
        ) : (
          <span className="px-2 text-center text-xs text-muted-foreground">
            {hovered ? t("history.history-panel.rendering-preview") : idleText}
          </span>
        )}
        {hovered && (
          <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-xs font-medium text-white">
            {hovered.name}
          </span>
        )}
      </div>
    </div>
  )
}
