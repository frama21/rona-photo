import { useAppStore } from "@/app/stores"
import { formatAperture, formatFocalLength, formatShutter } from "@/shared/helpers/format.helpers"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

/**
 * Exposure readout under the histogram (Design.md §3): the active photo's
 * ISO, Shutter, Aperture, focal length in instrument mono, like a light
 * meter's LCD. Shows real values when the photo carries EXIF, and a muted
 * fallback when it doesn't (many delivered/exported photos have EXIF stripped),
 * so the readout is always visibly present while a photo is open.
 */
export function ExifReadout({ className }: Readonly<{ className?: string }>): React.JSX.Element | null {
  const t = useT()

  const editingId = useEditorStore(s => s.editingImageId)

  const exif = useAppStore(s => {
    const id = editingId ?? s.catalog.activeImageId
    return s.catalog.images.find(i => i.id === id)?.exif ?? null
  })

  // No active photo at all → nothing to read.
  if (!exif) return null

  const parts = [
    exif.iso != null ? `ISO ${exif.iso}` : null,
    formatShutter(exif.shutter),
    formatAperture(exif.aperture),
    formatFocalLength(exif.focalLength)
  ].filter((p): p is string => p != null && p !== "—")

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-3 text-xs tabular-nums leading-4 text-muted-foreground",
        className
      )}
      aria-label={t("develop.exif-readout.exposure-of-the-active")}
    >
      {parts.length > 0 ? (
        parts.map(p => <span key={p}>{p}</span>)
      ) : (
        <span className="text-muted-foreground">{t("develop.exif-readout.no-exposure-exif")}</span>
      )}
    </div>
  )
}
