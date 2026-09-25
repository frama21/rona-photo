import { useEffect } from "react"
import { useT } from "@/shared/i18n"
import { useWelcomeStore } from "../stores/welcome.store"
import { RecentProjectItem } from "./RecentProjectItem"

/** The recent projects (loaded when Welcome shows); hidden when there are none. */
export function RecentProjects() {
  const t = useT()
  const recents = useWelcomeStore(s => s.recents)

  useEffect(() => {
    useWelcomeStore.getState().refreshRecents()
  }, [])

  if (recents.length === 0) return null
  return (
    <section aria-label={t("welcome.welcome-page.recent-projects")} className="w-full max-w-md">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t("welcome.welcome-page.recent-projects-2")}
      </h2>
      <ul className="space-y-1.5">
        {recents.map(project => (
          <RecentProjectItem key={project.id} project={project} />
        ))}
      </ul>
    </section>
  )
}
