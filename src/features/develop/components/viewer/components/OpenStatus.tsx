import { Spinner } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/**
 * A small, non-blocking note while a photo opens: "Loading image…" until it can be edited, then "Refining…" while its
 * 8-bit rendering finishes in the background (sliders already work). A RAW shown from its camera preview says so
 * ("Preview — loading the RAW…") until its own pixels are in (ADR-0030). It sits at the top edge, never over the photo,
 * does not take pointer events, and does not spin under reduced motion. On a phone it sits below the mini histogram
 * overlay (top left, 48 px).
 * When the view is zoomed past the preview and full resolution is not available on this device, it says "Preview
 * detail" (no spinner) so the user knows what they see is not the photo's full resolution (ADR-0051).
 * @param props - Whether the photo is still loading, shown from its camera preview, or editable but refining, and
 * whether the zoomed view is only preview detail.
 * @returns The note, or nothing.
 */
export function OpenStatus({
  loading,
  refining,
  preview,
  previewDetail = false
}: Readonly<{ loading: boolean; refining: boolean; preview: boolean; previewDetail?: boolean }>) {
  const t = useT()
  const busy = loading || refining || preview
  if (!busy && !previewDetail) return null
  let label = t("develop.image-viewer.refining")
  if (loading) label = t("develop.image-viewer.loading-image")
  else if (preview) label = t("develop.image-viewer.raw-preview")
  else if (!refining) label = t("develop.image-viewer.preview-detail")
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute left-1/2 top-[calc(3.5rem+env(safe-area-inset-top)+3.75rem)] md:top-3 z-(--z-panel) flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-panel-border bg-toolbar px-2.5 py-1 text-xs text-muted-foreground"
    >
      {busy && <Spinner />}
      <span>{label}</span>
    </div>
  )
}
