import { useThumbnail } from "@/shared/services/catalog"
import { Skeleton } from "@/shared/components/ui"
import type { SourceThumbProps } from "../types/preset-sync.types"

/** The source photo's small thumbnail. */
export function SourceThumb({ image }: Readonly<SourceThumbProps>) {
  const url = useThumbnail(image, "sm")
  if (!url) return <Skeleton className="h-12 w-12 shrink-0 rounded" />
  return (
    <img
      src={url}
      alt={image.fileName}
      className="h-12 w-12 shrink-0 rounded border border-panel-border object-cover"
    />
  )
}
