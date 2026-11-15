import { useState } from "react"
import { Plus } from "lucide-react"
import { Button, Input } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { createBrowserProject } from "../services/welcome-actions.service"
import { useWelcomeStore } from "../stores/welcome.store"

/** "New project", which turns into a name prompt and creates a browser-storage project; the main action only where folders cannot be opened. */
export function NewProjectAction({ primary = false }: Readonly<{ primary?: boolean }>) {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  const [namePromptOpen, setNamePromptOpen] = useState(false)
  const [projectName, setProjectName] = useState("My Photos")

  if (!namePromptOpen)
    return (
      <Button
        variant={primary ? "flat" : "outlined"}
        color={primary ? "accent" : "neutral"}
        size="large"
        data-preload="routes"
        onClick={() => setNamePromptOpen(true)}
        disabled={busy}
        prependIcon={<Plus aria-hidden="true" />}
      >
        {t("welcome.welcome-page.new-project")}
      </Button>
    )
  return (
    <form
      className="flex w-full max-w-sm items-center gap-2"
      onSubmit={e => {
        e.preventDefault()
        void createBrowserProject(projectName)
      }}
    >
      <Input
        id="new-project-name"
        name="new-project-name"
        ref={el => el?.focus()}
        value={projectName}
        onChange={e => setProjectName(e.target.value)}
        aria-label={t("welcome.welcome-page.project-name")}
        placeholder={t("welcome.welcome-page.project-name")}
        size="regular"
        className="flex-1"
      />
      <Button variant="flat" color="accent" size="small" type="submit" disabled={busy}>
        {t("common.create")}
      </Button>
      <Button variant="text" size="small" type="button" onClick={() => setNamePromptOpen(false)}>
        {t("common.cancel")}
      </Button>
    </form>
  )
}
