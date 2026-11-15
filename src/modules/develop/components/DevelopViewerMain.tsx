import { ShortcutLegend } from "@/shared/components/shortcut-legend/ShortcutLegend"
import { useT } from "@/shared/i18n"
import { photoLift } from "../helpers/mobile-chrome.helper"
import { useEditingImage } from "../hooks/use-editing-image.hook"
import { useRenderPipeline } from "../pipeline"
import { useDevelopUiStore } from "../stores/develop-ui.store"
import { DevelopPhotoContextMenu } from "./photo-info"
import { ImageViewer } from "./viewer"

/** The viewer area; owns the single render pipeline of the Develop screen. */
export function DevelopViewerMain() {
  const t = useT()
  const image = useEditingImage()
  const pipeline = useRenderPipeline(image)
  const lift = useDevelopUiStore(photoLift)
  if (!image) return null
  return (
    <main
      id="main-content"
      aria-label={t("common.develop")}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col transition-transform duration-(--dur-slow) ease-out motion-reduce:transition-none"
      style={lift ? { transform: `translateY(${-lift}px)` } : undefined}
    >
      <DevelopPhotoContextMenu image={image}>
        <div className="flex min-h-0 flex-1 flex-col">
          <ImageViewer image={image} pipeline={pipeline} />
        </div>
      </DevelopPhotoContextMenu>
      <ShortcutLegend screen="develop" />
    </main>
  )
}
