import { AlertTriangle } from "lucide-react"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/**
 * Shown over the stage when a photo could not be decoded: says so and offers another try, instead of the viewer
 * staying blank. Sits at the top edge like the "Loading image…" note, but takes clicks for its button. When the
 * original is gone from the folder (moved or deleted outside RONA) it says that instead: the cached preview stays on
 * screen but cannot be edited, and Retry opens it again once the file is back. On a phone it sits below the mini
 * histogram overlay (top left, 48 px), so neither covers the other.
 * @param props - `onRetry` opens the photo again; `missing` when the original was not found in the folder.
 * @returns The note.
 */
export function OpenFailed({ onRetry, missing }: Readonly<{ onRetry: () => void; missing?: boolean }>) {
  const t = useT()
  return (
    <div
      role="alert"
      className="absolute left-1/2 top-[calc(3.5rem+env(safe-area-inset-top)+3.75rem)] md:top-3 z-(--z-panel) flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-3xl border border-status-error/50 bg-toolbar py-1 pl-3 pr-1 text-xs text-foreground"
    >
      <AlertTriangle className="size-3.5 shrink-0 text-status-error" aria-hidden="true" />
      <span className="min-w-0 text-pretty">
        {t(missing ? "develop.image-viewer.original-missing" : "develop.image-viewer.open-failed")}
      </span>
      <Button variant="outlined" size="small" className="rounded-full" onClick={onRetry}>
        {t("develop.image-viewer.retry")}
      </Button>
    </div>
  )
}
