import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useThumbnail } from "@/shared/services/catalog"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { MAX_W, MAX_H } from "@/modules/develop/components/left-panel/constants/navigator-mini.constant"

function NavigatorInner({ image }: Readonly<{ image: ImageRecord }>): React.JSX.Element {
  const t = useT()

  const thumb = useThumbnail(image, "md")
  const zoom = useEditorStore(s => s.zoom)
  const viewport = useEditorStore(s => s.viewport)

  const aspect = image.dimensions.height > 0 ? image.dimensions.width / image.dimensions.height : 3 / 2
  // Fit the photo's aspect into the box so the thumbnail fills it exactly —
  // then the viewport rect maps 1:1 to box percentages.
  let bw = MAX_W
  let bh = MAX_W / aspect
  if (bh > MAX_H) {
    bh = MAX_H
    bw = MAX_H * aspect
  }

  return (
    <div className="flex flex-col items-center gap-1.5 px-2 py-2">
      <div
        className="relative overflow-hidden rounded bg-image-bg"
        style={{ width: bw, height: bh }}
        role="img"
        aria-label={t("develop.navigator-mini.photo-navigator")}
      >
        {thumb ? (
          <img src={thumb} alt="" className="h-full w-full object-cover" draggable={false} />
        ) : (
          <div className="h-full w-full animate-shimmer" />
        )}
        {zoom !== 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute rounded-[1px] border border-selection bg-selection/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]"
            style={{
              left: `${(viewport.cx - viewport.w / 2) * 100}%`,
              top: `${(viewport.cy - viewport.h / 2) * 100}%`,
              width: `${viewport.w * 100}%`,
              height: `${viewport.h * 100}%`
            }}
          />
        )}
      </div>
      <span className="font-mono text-xs text-muted-foreground">
        {zoom === 0 ? t("develop.zoom-controls.fit") : `${Math.round(zoom * 100)}%`}
      </span>
    </div>
  )
}

/** Left-panel Navigator (UID §7.2): the photo with the current view region. */
export function NavigatorMini(): React.JSX.Element {
  const t = useT()

  const editingId = useEditorStore(s => s.editingImageId)

  const image = useAppStore(s => s.catalog.images.find(i => i.id === editingId) ?? null)
  if (!image) {
    return <p className="px-2 py-2 text-xs text-muted-foreground">{t("develop.navigator-mini.no-image-open")}</p>
  }
  return <NavigatorInner key={image.id} image={image} />
}
