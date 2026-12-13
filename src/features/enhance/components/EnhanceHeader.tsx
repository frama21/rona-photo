import { ImageUpscale } from "lucide-react"
import { DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The Enhancement dialog's title and description. */
export function EnhanceHeader() {
  const t = useT()
  return (
    <DialogHeader>
      <DialogTitle className="flex items-center gap-2">
        <ImageUpscale className="size-4 text-accent-strong" aria-hidden="true" />
        {t("ai.enhancement-dialog.enhancement")}
      </DialogTitle>
      <DialogDescription>{t("ai.enhancement-dialog.bake-one-ai-enhancement")}</DialogDescription>
    </DialogHeader>
  )
}
