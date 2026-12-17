import type { ImageRecord } from "@/core/entities/image-record"
import type { PipelineState } from "@/features/develop/types"

export interface ImageViewerProps {
  image: ImageRecord
  pipeline: PipelineState
}
