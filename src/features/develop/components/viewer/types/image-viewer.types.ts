import type { ImageRecord } from "@/shared/entities/image-record"
import type { PipelineState } from "@/features/develop/types"

export interface ImageViewerProps {
  image: ImageRecord
  pipeline: PipelineState
}
