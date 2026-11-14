import { useEffect } from "react"
import { Skeleton } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useWelcomeStore } from "../stores/welcome.store"
import { RecentProjectItem } from "./RecentProjectItem"

/** The recent projects (loaded when Welcome shows); hidden when there are none. */
export function RecentProjects() {
  const t = useT()
  const recents = useWelcomeStore(s => s.recents)
  const loaded = useWelcomeStore(s => s.recentsLoaded)

  useEffect(() => {
    useWelcomeStore.getState().refreshRecents()
  }, [])

  if (!loaded) {
    // The list reads from storage: say so (after 150 ms) instead of letting it pop in under the buttons.
    return (
      <div className="w-full max-w-md" aria-hidden="true">
        <Skeleton className="animate-delayed-in h-12 w-full" />
      </div>
    )
  }
  if (recents.length === 0) return null
  return (
    <section
      aria-label={t("welcome.welcome-page.recent-projects")}
      className="animate-rise w-full max-w-md [animation-delay:240ms]"
    >
      <h2 className="mb-2 text-xs font-semibold text-muted-foreground">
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
