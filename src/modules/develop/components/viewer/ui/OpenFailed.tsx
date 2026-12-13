import { AlertTriangle } from "lucide-react"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/**
 * Shown over the stage when a photo could not be decoded: says so and offers another try, instead of the viewer
 * staying blank. Sits at the top edge like the "Loading image…" note, but takes clicks for its button.
 * @param props - `onRetry` opens the photo again.
 * @returns The note.
 */
export function OpenFailed({ onRetry }: Readonly<{ onRetry: () => void }>) {
  const t = useT()
  return (
    <div
      role="alert"
      className="absolute left-1/2 top-[calc(3.5rem+env(safe-area-inset-top)+0.75rem)] md:top-3 z-(--z-panel) flex -translate-x-1/2 items-center gap-2 rounded-full border border-status-error/50 bg-toolbar py-1 pl-3 pr-1 text-xs text-foreground"
    >
      <AlertTriangle className="size-3.5 shrink-0 text-status-error" aria-hidden="true" />
      <span>{t("develop.image-viewer.open-failed")}</span>
      <Button variant="outlined" size="small" className="rounded-full" onClick={onRetry}>
        {t("develop.image-viewer.retry")}
      </Button>
    </div>
  )
}
