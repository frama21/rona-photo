/** The top bar's project menu (logo + name): import, sidecars, rename, switch and close project. */
import { useState } from "react"
import { ArrowLeftRight, ChevronDown, FileDown, ImagePlus, PencilLine, X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import {
  RonaMark,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  promptDialog,
  toast
} from "@/shared/components/ui"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import type { RecentProject } from "@/core/entities/project-db"

export function ProjectMenu() {
  const t = useT()

  const view = useAppStore(s => s.ui.view)
  const setView = useAppStore(s => s.ui.setView)
  const openModal = useAppStore(s => s.ui.openModal)
  const projectName = useAppStore(s => s.catalog.projectName)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const projectId = useAppStore(s => s.catalog.projectId)
  const readOnly = useAppStore(s => s.catalog.readOnly)
  /** The other recent projects, read when the project menu opens (Switch project). */
  const [otherProjects, setOtherProjects] = useState<RecentProject[]>([])
  // Persistence flushes a pending save itself when the open project changes (app/persistence).
  /** Closes the project and returns to Welcome. */
  const closeProject = async () => {
    if ((await (await import("@/shared/services/catalog")).leaveProject()) === "stay") return
    useAppStore.getState().catalog.closeProject()
    setView("welcome")
  }

  /** Asks for a new project name and saves it (the recent list follows). */
  const renameProject = async () => {
    const name = await promptDialog({
      title: t("shell.top-navbar.rename-project-title"),
      label: t("shell.top-navbar.project-name"),
      defaultValue: projectName,
      confirmLabel: t("shell.top-navbar.rename")
    })
    if (!name || name === projectName) return
    useAppStore.getState().catalog.renameProject(name)
    const { refreshRecentCount } = await import("@/shared/services/catalog")
    await refreshRecentCount()
  }

  /**
   * Opens another recent project in place of this one.
   * @param id - The project to open.
   */
  const switchProject = async (id: string) => {
    const { openRecentProject } = await import("@/features/welcome/services")
    await openRecentProject(id)
  }

  /**
   * Refreshes the Switch project list when the project menu opens.
   * @param open - Whether the menu is opening.
   */
  const onProjectMenuOpen = (open: boolean) => {
    if (!open) return
    void import("@/shared/services/catalog")
      .then(({ getRecentProjects }) => getRecentProjects())
      .then(recents => setOtherProjects(recents.filter(r => r.id !== projectId)))
      .catch(() => setOtherProjects([]))
  }

  /** Writes sidecars for the selected (or active) photos; folder-bound projects only. */
  const handleWriteSidecars = async () => {
    if (projectMode !== "directory") {
      toast({
        type: "error",
        title: t("shell.top-navbar.sidecars-unavailable"),
        description: t("shell.top-navbar.available-for-folder-bound")
      })
      return
    }
    const catalog = useAppStore.getState().catalog
    const activeIds = catalog.activeImageId ? [catalog.activeImageId] : []
    const ids = catalog.selectedImageIds.length > 0 ? catalog.selectedImageIds : activeIds
    const records = catalog.images.filter(img => ids.includes(img.id))
    if (records.length === 0) {
      toast({ type: "info", title: t("shell.top-navbar.no-photos-selected") })
      return
    }
    // Loaded on demand: the sidecar writer is not needed to draw the top bar.
    const { writeSidecar } = await import("@/shared/services/catalog")
    let written = 0
    for (const record of records) {
      if (await writeSidecar(record)) written++
    }
    if (written > 0) {
      toast({ type: "success", title: t("shell.top-navbar.sidecars-written", { count: written }) })
    } else {
      toast({ type: "error", title: t("shell.top-navbar.no-sidecars-written") })
    }
  }

  return (
    <DropdownMenu onOpenChange={onProjectMenuOpen}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="text"
            size="small"
            className={cn(
              "min-w-0 max-w-full justify-start gap-2 overflow-hidden px-2",
              view === "develop" && "max-md:hidden"
            )}
            // The visible project name stays in the accessible name (WCAG 2.5.3 label in name).
            aria-label={
              projectName
                ? `${projectName}, ${t("shell.top-navbar.project-menu")}`
                : t("shell.top-navbar.project-menu")
            }
          >
            <RonaMark size={24} className="shrink-0" />
            {projectName && <span className="min-w-0 truncate text-sm font-medium leading-5">{projectName}</span>}
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => openModal("import")}>
          <ImagePlus aria-hidden="true" />
          {t("shell.top-navbar.import-photos")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={projectMode !== "directory"} onSelect={() => void handleWriteSidecars()}>
          <FileDown aria-hidden="true" />
          {t("shell.top-navbar.write-sidecars-json-xmp")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={readOnly} onSelect={() => void renameProject()}>
          <PencilLine aria-hidden="true" />
          {t("shell.top-navbar.rename-project")}
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <ArrowLeftRight aria-hidden="true" />
            {t("shell.top-navbar.switch-project")}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {otherProjects.length === 0 ? (
              <DropdownMenuItem disabled>{t("shell.top-navbar.no-other-projects")}</DropdownMenuItem>
            ) : (
              otherProjects.map(p => (
                <DropdownMenuItem key={p.id} onSelect={() => void switchProject(p.id)}>
                  <span className="min-w-0 max-w-56 truncate">{p.name}</span>
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem onSelect={closeProject}>
          <X aria-hidden="true" />
          {t("shell.top-navbar.close-project")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
