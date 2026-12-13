import { Plus } from "lucide-react"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useWelcomeStore } from "../stores/welcome.store"

/** "New project": opens the name prompt (NewProjectForm, its own row); the main action only where folders cannot be opened. */
export function NewProjectAction({
  primary = false,
  expanded,
  onOpen
}: Readonly<{ primary?: boolean; expanded: boolean; onOpen: () => void }>) {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  return (
    <Button
      variant={primary ? "flat" : "outlined"}
      color={primary ? "accent" : "neutral"}
      size="large"
      data-preload="routes"
      aria-expanded={expanded}
      onClick={onOpen}
      disabled={busy}
      prependIcon={<Plus aria-hidden="true" />}
    >
      {t("welcome.welcome-page.new-project")}
    </Button>
  )
}
