import { Loader2 } from "lucide-react"
import { useT } from "@/shared/i18n"

/**
 * A small, non-blocking note while a photo opens: "Loading image…" until it can be edited, then "Refining…" while its
 * 8-bit rendering finishes in the background (sliders already work). A RAW shown from its camera preview says so
 * ("Preview — loading the RAW…") until its own pixels are in (ADR-0030). It sits at the top edge, never over the photo,
 * does not take pointer events, and does not spin under reduced motion.
 * @param props - Whether the photo is still loading, shown from its camera preview, or editable but refining.
 * @returns The note, or nothing.
 */
export function OpenStatus({
  loading,
  refining,
  preview
}: Readonly<{ loading: boolean; refining: boolean; preview: boolean }>) {
  const t = useT()
  if (!loading && !refining && !preview) return null
  let label = t("develop.image-viewer.refining")
  if (loading) label = t("develop.image-viewer.loading-image")
  else if (preview) label = t("develop.image-viewer.raw-preview")
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute left-1/2 top-3 z-(--z-panel) flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-panel-border bg-toolbar px-2.5 py-1 text-xs text-muted-foreground"
    >
      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
