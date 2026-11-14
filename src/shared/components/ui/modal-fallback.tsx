import { Loader2 } from "lucide-react"
import { useT } from "@/shared/i18n"

/**
 * What a modal shows while its lazy chunk loads (the first click on Export or Settings): a dimmed backdrop with a
 * spinner, after 150 ms, so the click visibly did something and a fast load shows nothing extra.
 * @returns The placeholder.
 */
export function ModalFallback() {
  const t = useT()
  return (
    <output
      aria-label={t("ui.loading")}
      className="animate-delayed-in fixed inset-0 z-(--z-dialog) flex items-center justify-center bg-(--scrim)"
    >
      <Loader2 className="size-6 animate-spin text-foreground motion-reduce:animate-none" aria-hidden="true" />
    </output>
  )
}
