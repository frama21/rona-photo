import { onProjectSwitch } from "../../catalog/services/project.service"
import { disposeThumbnailRenderer } from "./thumbnail.service"
import { disposePreviewRenderer } from "./preview-render.service"
import { resetThumbnailFreshness } from "./thumbnail-freshness.service"
import { stopWarmup } from "./warmup.service"
import { disposeEditSources } from "./preview-loader.service"
import { stopSyncRefresh } from "./sync-refresh.service"

// Opening another project must not reuse the previous one's offscreen thumbnail/preview renderers, nor keep its photos
// in memory.
onProjectSwitch(() => {
  disposeThumbnailRenderer()
  disposePreviewRenderer()
  stopWarmup()
  stopSyncRefresh()
  disposeEditSources()
  resetThumbnailFreshness()
})
