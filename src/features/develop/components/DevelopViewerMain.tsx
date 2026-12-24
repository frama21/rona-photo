import { DevelopSelectionBar } from "./DevelopSelectionBar"
import { ShortcutLegend } from "@/shared/components/ShortcutLegend"
import { formatBadge } from "@/core/entities/image-record"
import { Banner, Badge } from "@/shared/components/ui"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { photoLift } from "../helpers"
import { useEditingImage, useRenderPipeline } from "../hooks"
import { useDevelopUiStore, useEditorStore } from "../stores"
import { DevelopPhotoContextMenu } from "./PhotoInfo"
import { ImageViewer } from "./viewer"

/** The viewer area; owns the single render pipeline of the Develop screen. */
export function DevelopViewerMain() {
  const t = useT()
  const image = useEditingImage()
  const pipeline = useRenderPipeline(image)
  const lift = useDevelopUiStore(photoLift)
  const cropping = useEditorStore(s => s.activeTool === "crop")
  if (!image) return null
  return (
    <main
      id="main-content"
      aria-label={t("common.develop")}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col transition-transform duration-(--dur-slow) ease-out motion-reduce:transition-none"
      style={lift ? { transform: `translateY(${-lift}px)` } : undefined}
    >
      {/* The canvas column's head, outside the canvas and not a card: the file name and its format. */}
      <div className="hidden h-10 shrink-0 items-center justify-between gap-3 px-4 md:flex">
        <span className="min-w-0 truncate text-sm font-medium" title={image.fileName}>
          {image.fileName}
        </span>
        <Badge variant={image.isRaw ? "secondary" : "default"}>{formatBadge(image)}</Badge>
      </div>
      {image.fromEmbeddedPreview && (
        <Banner
          title={t("metadata.embedded-preview.title")}
          // Phone: below the top bar and the mini histogram, which float over this column.
          className="mt-[calc(3.5rem+env(safe-area-inset-top)+3.75rem)] md:mt-0"
        >
          {t("metadata.embedded-preview.body")}
        </Banner>
      )}
      <DevelopPhotoContextMenu image={image}>
        {/* Phone: while cropping, inset the photo so the corner and edge handles sit fully on screen. */}
        <div className={cn("relative flex min-h-0 flex-1 flex-col", cropping && "p-4 md:p-0")}>
          <ImageViewer image={image} pipeline={pipeline} />
          {/* Floats at the canvas's bottom centre, above the legend and the filmstrip. */}
          <DevelopSelectionBar />
        </div>
      </DevelopPhotoContextMenu>
      <ShortcutLegend screen="develop" />
    </main>
  )
}
