import { FileWarning } from "lucide-react"
import type { ImageRecord } from "@/shared/entities/image-record"
import { Badge } from "@/shared/components/ui"

export function UnsupportedCard({ image }: Readonly<{ image: ImageRecord }>) {
  const ext = image.fileName.split(".").pop()?.toUpperCase() ?? "FILE"
  return (
    <div className="flex max-w-sm flex-col items-center gap-3 rounded-lg border border-panel-border bg-panel p-8 text-center">
      <FileWarning className="h-10 w-10 text-status-warning" aria-hidden="true" />
      <Badge variant="secondary" className="font-mono">
        {ext}
      </Badge>
      <p className="text-sm font-medium">{image.fileName}</p>
      <p className="text-xs text-muted-foreground">
        {image.decodeError ??
          (image.isRaw
            ? "This RAW file could not be decoded (unsupported compression?)"
            : "Format not supported by this browser")}
      </p>
    </div>
  )
}
