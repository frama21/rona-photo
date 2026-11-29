import { AlertTriangle } from "lucide-react"
import type { ImageRecord } from "@/shared/entities/image-record"
import { Badge, KeyValueList, KeyValueRow } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The short app names shown in the "From" row. */
const APP_SHORT_NAMES: Record<string, string> = { "rona-photo": "RONA", "nata-sort": "NATA", "kala-video": "KALA" }

export function FileSection({ image }: Readonly<{ image: ImageRecord }>) {
  const t = useT()

  const format = image.isRaw ? "RAW" : (image.mimeType.split("/")[1] ?? "image").toUpperCase()
  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-foreground" title={image.fileName}>
          {image.fileName}
        </span>
        <Badge variant={image.isRaw ? "secondary" : "default"}>{format}</Badge>
      </div>
      <p className="truncate text-muted-foreground" title={image.relativePath}>
        {image.relativePath}
      </p>
      {image.missing && (
        <p className="flex items-center gap-1.5 text-status-warning">
          <AlertTriangle aria-hidden className="h-3.5 w-3.5 shrink-0" />
          {t("metadata.file-section.source-file-is-missing")}
        </p>
      )}
      {image.source && (
        <KeyValueList>
          <KeyValueRow
            label={t("metadata.file-section.from")}
            value={`${image.source.path.split("/").at(-1)} · ${APP_SHORT_NAMES[image.source.app] ?? image.source.app}`}
            title={image.source.path}
          />
        </KeyValueList>
      )}
      {image.unsupported && (
        <p className="flex items-start gap-1.5 text-status-warning">
          <AlertTriangle aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 wrap-break-word">
            {image.decodeError ?? "Format not supported by this browser"}
          </span>
        </p>
      )}
    </div>
  )
}
