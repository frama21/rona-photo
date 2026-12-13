import { useState } from "react"
import { Button, Input } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { createBrowserProject } from "../services/welcome-actions.service"
import { useWelcomeStore } from "../stores/welcome.store"

/** The name prompt of "New project": one row of equal-height controls (name, Create, Cancel) that creates a browser-storage project. */
export function NewProjectForm({ onCancel }: Readonly<{ onCancel: () => void }>) {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  const [projectName, setProjectName] = useState("My Photos")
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
        className="min-w-0 flex-1"
      />
      <Button variant="flat" color="accent" size="regular" type="submit" disabled={busy} className="shrink-0">
        {t("common.create")}
      </Button>
      <Button variant="text" size="regular" type="button" onClick={onCancel} className="shrink-0">
        {t("common.cancel")}
      </Button>
    </form>
  )
}
