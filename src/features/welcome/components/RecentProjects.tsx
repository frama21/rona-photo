import { useEffect } from "react"
import { Skeleton } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import { useWelcomeStore } from "../stores/welcome.store"
import { RecentProjectItem } from "./RecentProjectItem"

/** The recent projects (loaded when Welcome shows); hidden when there are none. */
export function RecentProjects({ className }: Readonly<{ className?: string }>) {
  const t = useT()
  const recents = useWelcomeStore(s => s.recents)
  const loaded = useWelcomeStore(s => s.recentsLoaded)

  useEffect(() => {
    useWelcomeStore.getState().refreshRecents()
  }, [])

  if (!loaded) {
    // The list reads from storage: say so (after 150 ms) instead of letting it pop in under the buttons.
    return (
      <div className={cn("w-full", className)} aria-hidden="true">
        <Skeleton className="animate-delayed-in h-12 w-full" />
      </div>
    )
  }
  if (recents.length === 0) return null
  return (
    <section
      aria-label={t("welcome.welcome-page.recent-projects")}
      className={cn(
        "animate-rise w-full self-start rounded-[12px] border border-panel-border bg-surface-1 p-2 [animation-delay:240ms]",
        className
      )}
    >
      <h2 className="px-2 pt-1 pb-2 text-[13px] font-semibold text-muted-foreground">
        {t("welcome.welcome-page.recent-projects-2")}
      </h2>
      <ul className="space-y-0.5">
        {recents.map(project => (
          <RecentProjectItem key={project.id} project={project} />
        ))}
      </ul>
    </section>
  )
}
