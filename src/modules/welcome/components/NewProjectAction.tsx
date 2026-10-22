import { useState } from "react"
import { ImagePlus } from "lucide-react"
import { Button, Input } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { createBrowserProject } from "../services/welcome-actions.service"
import { useWelcomeStore } from "../stores/welcome.store"

/** "New project", which turns into a name prompt and creates a browser-storage project. */
export function NewProjectAction() {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  const [namePromptOpen, setNamePromptOpen] = useState(false)
  const [projectName, setProjectName] = useState("My Photos")

  if (!namePromptOpen)
    return (
      <Button
        className="h-11 w-80 md:h-9"
        data-preload="routes"
        onClick={() => setNamePromptOpen(true)}
        disabled={busy}
      >
        <ImagePlus aria-hidden="true" /> {t("welcome.welcome-page.new-project")}
      </Button>
    )
  return (
    <form
      className="flex w-80 items-center gap-2"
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
        className="h-9 flex-1"
      />
      <Button type="submit" size="sm" disabled={busy}>
        {t("common.create")}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setNamePromptOpen(false)}>
        {t("common.cancel")}
      </Button>
    </form>
  )
}
