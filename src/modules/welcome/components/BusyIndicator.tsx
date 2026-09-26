import { Loader2 } from "lucide-react"
import { useT } from "@/shared/i18n"
import { useWelcomeStore } from "../stores/welcome.store"

/** "Opening project…" while a project action runs. */
export function BusyIndicator() {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  if (!busy) return null
  return (
    <div className="flex w-80 items-center gap-2 text-xs text-muted-foreground" role="status">
      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      <span>{t("welcome.welcome-page.opening-project")}</span>
    </div>
  )
}
