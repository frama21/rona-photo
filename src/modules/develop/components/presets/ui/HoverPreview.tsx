/** Desktop hover preview (presets, profiles): the open photo rendered with the hovered look, in a fixed 3:2 box. */

import * as React from "react"
import { applyPartialSettings } from "@/shared/entities/edit-settings"
import { renderSignature, type ImageRecord } from "@/shared/entities/image-record"
import { renderSettingsPreview } from "@/shared/services/catalog"
import { PreviewPane } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { Look } from "@/modules/develop/components/presets/types/preset-gallery.types"

/**
 * A hover preview that takes no room until something is hovered: it floats over the top of the list below (pointer
 * events pass through, so the rows under it keep their hover and nothing shifts).
 * @param props - The preview to float.
 * @returns The floating slot, or nothing while idle.
 */
export function FloatingPreview({
  active,
  children
}: Readonly<{ active: boolean; children: React.ReactNode }>): React.JSX.Element | null {
  if (!active) return null
  return (
    <div className="relative z-10 h-0">
      <div className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden rounded-md border border-panel-border bg-surface shadow-e1">
        {children}
      </div>
    </div>
  )
}

export function HoverPreview({
  image,
  hovered
}: Readonly<{
  image: ImageRecord
  hovered: Look | null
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
    <FloatingPreview active={hovered !== null}>
      <PreviewPane
        url={previewUrl}
        message={t("history.history-panel.rendering-preview")}
        caption={hovered?.name}
      />
    </FloatingPreview>
  )
}
