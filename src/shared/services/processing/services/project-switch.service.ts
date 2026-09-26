import { onProjectSwitch } from "../../catalog/services/project.service"
import { disposeThumbnailRenderer } from "./thumbnail.service"
import { disposePreviewRenderer } from "./preview-render.service"

// Opening another project must not reuse the previous one's offscreen thumbnail/preview renderers.
onProjectSwitch(() => {
  disposeThumbnailRenderer()
  disposePreviewRenderer()
})
