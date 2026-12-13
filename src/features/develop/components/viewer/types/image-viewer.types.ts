import type { ImageRecord } from "@/shared/entities/image-record/index"
import type { PipelineState } from "@/features/develop/types/use-render-pipeline.types"

export interface ImageViewerProps {
  image: ImageRecord
  pipeline: PipelineState
}
