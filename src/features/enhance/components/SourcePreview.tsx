import { useThumbnail } from "@/shared/services/catalog"
import type { SourcePreviewProps } from "../types/enhance.types"

/** The first RAW target, as a thumbnail with a caption. */
export function SourcePreview({ image, caption }: Readonly<SourcePreviewProps>) {
  const url = useThumbnail(image, "md")
  return (
    <figure className="w-32 shrink-0">
      <div className="aspect-square overflow-hidden rounded-md border border-panel-border bg-image-bg">
        {url ? (
          <img src={url} alt={image.fileName} className="h-full w-full object-cover" draggable={false} />
        ) : null}
      </div>
      <figcaption className="mt-1.5 text-center text-xs text-muted-foreground">{caption}</figcaption>
    </figure>
  )
}
