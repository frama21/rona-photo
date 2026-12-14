import { onProjectSwitch } from "../../catalog/services/project.service"
import { disposeThumbnailRenderer } from "./thumbnail.service"
import { disposePreviewRenderer } from "./preview-render.service"
import { resetThumbnailFreshness } from "./thumbnail-freshness.service"
import { stopWarmup } from "./warmup.service"

// Opening another project must not reuse the previous one's offscreen thumbnail/preview renderers.
onProjectSwitch(() => {
  disposeThumbnailRenderer()
  disposePreviewRenderer()
  stopWarmup()
  resetThumbnailFreshness()
})
