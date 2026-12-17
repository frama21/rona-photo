import { Spinner } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useWelcomeStore } from "../stores"

/** "Opening project…" while a project action runs. */
export function BusyIndicator() {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  if (!busy) return null
  return (
    <output className="flex w-80 items-center justify-center gap-2 text-xs text-muted-foreground">
      <Spinner />
      <span>{t("welcome.welcome-page.opening-project")}</span>
    </output>
  )
}
