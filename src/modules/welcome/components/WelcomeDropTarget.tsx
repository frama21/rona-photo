import { ImagePlus } from "lucide-react"
import { useT } from "@/shared/i18n"
import { useFileDrag } from "../hooks/use-file-drag.hook"
import { dropPhotosAsProject } from "../services/welcome-actions.service"

/** Drag photos or folders onto Welcome: a full-window drop overlay that starts a new project with them. Pointer devices only. */
export function WelcomeDropTarget() {
  const t = useT()
  const dragging = useFileDrag((entries, handles) => void dropPhotosAsProject(entries, handles))
  if (!dragging) return null
  return (
    <div
      aria-hidden="true"
      className="animate-fade-in pointer-events-none fixed inset-3 z-(--z-dialog) hidden flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-selection bg-background text-center pointer-fine:flex"
    >
      <ImagePlus className="size-10 text-selection" />
      <p className="text-base font-medium">{t("welcome.welcome-page.drop-title")}</p>
      <p className="text-sm text-muted-foreground">{t("welcome.welcome-page.drop-hint")}</p>
    </div>
  )
}
