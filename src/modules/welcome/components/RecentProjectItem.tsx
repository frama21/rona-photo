import { ChevronRight, FolderOpen, MoreVertical, Trash2 } from "lucide-react"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconTooltip
} from "@/shared/components/ui"
import { useLocale, useT } from "@/shared/i18n"
import { formatRelative } from "@/shared/helpers/format-intl.helper"
import { deleteRecentProject, openRecentProject } from "../services/welcome-actions.service"
import { useWelcomeStore } from "../stores/welcome.store"
import type { RecentProjectItemProps } from "../types/welcome.types"

/** One recent project: open it, or delete it from its menu. */
export function RecentProjectItem({ project }: Readonly<RecentProjectItemProps>) {
  const t = useT()
  const locale = useLocale()
  const busy = useWelcomeStore(s => s.busy)
  return (
    <li className="group flex min-h-14 items-center gap-1 rounded-lg px-2 transition-colors duration-(--dur-fast) pointer-fine:hover:bg-surface-2">
      <button
        type="button"
        data-preload="routes"
        className="flex min-w-0 flex-1 items-center gap-3 text-left pointer-coarse:min-h-11"
        onClick={() => void openRecentProject(project.id)}
        disabled={busy}
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-3"
        >
          <FolderOpen className="size-4 text-muted-foreground" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{project.name}</span>
          <span className="block text-xs text-muted-foreground">
            {t("common.photo-count", { count: project.imageCount })},{" "}
            {formatRelative(project.lastOpenedAt, locale)}
          </span>
        </span>
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
          aria-hidden="true"
        />
      </button>
      <DropdownMenu>
        <IconTooltip label={t("welcome.welcome-page.project-actions", { name: project.name })}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="text"
                size="small"
                label={t("welcome.welcome-page.project-actions", { name: project.name })}
                className="shrink-0"
                icon={<MoreVertical />}
              />
            }
          />
        </IconTooltip>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => void deleteRecentProject(project)}>
            <Trash2 className="mr-2 size-4" aria-hidden="true" /> {t("welcome.welcome-page.delete-project")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
