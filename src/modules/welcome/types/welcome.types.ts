import type * as React from "react"
import type { RecentProject } from "@/shared/entities/project-db"

/** Welcome's shared state: whether a project action is running, and the recent projects. */
export interface WelcomeState {
  busy: boolean
  recents: RecentProject[]
  /** The first read of the recent projects finished (an empty list is then final, not "still loading"). */
  recentsLoaded: boolean
  setBusy: (busy: boolean) => void
  /** Reloads the recent-projects list (empty on failure). */
  refreshRecents: () => void
}

export interface RecentProjectItemProps {
  project: RecentProject
}

export interface WelcomeMainProps {
  children: React.ReactNode
}
