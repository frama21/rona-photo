import type { ImageRecord } from "@/shared/entities/image-record/index"
import type { PipelineState } from "@/modules/develop/pipeline/index"

export interface ImageViewerProps {
  image: ImageRecord
  pipeline: PipelineState
}
