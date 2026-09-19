import { onProjectSwitch } from "@features/catalog/api/project-service"
import { disposeThumbnailRenderer } from "./thumbnail-service"
import { disposePreviewRenderer } from "./preview-render"

// Opening another project must not reuse the previous one's offscreen thumbnail/preview renderers.
onProjectSwitch(() => {
  disposeThumbnailRenderer()
  disposePreviewRenderer()
})
