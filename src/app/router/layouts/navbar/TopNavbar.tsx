/** Top bar (UID §5.2, design guide TopBar): logo and project, Library | Develop, Close project, Help, Settings, Export. */
import "@/app/modals/services/modal-registry.service"
import { Suspense, useState } from "react"
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronDown,
  CircleHelp,
  Download,
  FileDown,
  ImagePlus,
  PanelLeft,
  PanelLeftClose,
  PencilLine,
  Settings,
  X
} from "lucide-react"
import { useAppStore, hasModal } from "@/app/stores"
import {
  RonaMark,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  IconTooltip,
  Skeleton,
  promptDialog,
  Tabs,
  TabsList,
  TabsTrigger,
  toast
} from "@/shared/components/ui"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import type { RecentProject } from "@/shared/entities/project-db"
import { SaveStatusIndicator } from "./SaveStatusIndicator"

/** Holds the place of the screen's navbar actions (Develop: undo, redo, before/after) while their chunk loads. */
function NavbarActionsFallback() {
  return (
    <span aria-hidden="true" className="animate-delayed-in flex items-center gap-1">
      <Skeleton className="size-8 pointer-coarse:size-11" />
      <Skeleton className="size-8 pointer-coarse:size-11" />
    </span>
  )
}
import { routeForView } from "../../helpers"

export function TopNavbar() {
  const t = useT()

  const view = useAppStore(s => s.ui.view)
  const setView = useAppStore(s => s.ui.setView)
  const projectName = useAppStore(s => s.catalog.projectName)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const hasSelection = useAppStore(s => s.catalog.selectedImageIds.length > 0)
  const openModal = useAppStore(s => s.ui.openModal)
  const sidebarOpen = useAppStore(s => s.ui.sidebarOpen)
  const toggleSidebar = useAppStore(s => s.ui.toggleSidebar)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const projectId = useAppStore(s => s.catalog.projectId)
  const readOnly = useAppStore(s => s.catalog.readOnly)
  /** The other recent projects, read when the project menu opens (Switch project). */
  const [otherProjects, setOtherProjects] = useState<RecentProject[]>([])
  const NavbarActions = routeForView(view).navbarActions

  /**
   * Switches between Library and Develop.
   * @param mode - The tab's value.
   */
  const handleModeChange = (mode: string) => {
    if (mode === "develop") {
      if (!activeImageId) return
      setView("develop")
    } else if (mode === "library") {
      setView("library")
    }
  }

  // Persistence flushes a pending save itself when the open project changes (app/persistence).
  /** Closes the project and returns to Welcome. */
  const closeProject = () => {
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
    const { openRecentProject } = await import("@/features/welcome/services/welcome-actions.service")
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
    <header
      className={cn(
        // The iOS home-screen app draws under the status bar (black-translucent), so every navbar starts below it, plus a little breathing room.
        // Installed on desktop with Window Controls Overlay, it is also the window's title bar (globals.css).
        "[view-transition-name:navbar] flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b border-panel-border bg-toolbar pt-[calc(0.5rem+env(safe-area-inset-top))] titlebar-inset titlebar-drag md:grid md:h-12 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-3 md:pt-0",
        // Mobile Develop: transparent, floating over the full-screen photo, with a soft scrim and a thin outline around
        // every icon so they read on any image; below the status bar in a home-screen install (UID §8.2). The outline is
        // the icon's opposite: white around the dark icons of the light theme (a black one thickened and blurred them),
        // black around the light icons of the dark theme. No border at all: a transparent border still showed the scrim
        // repeating under it as a line.
        view === "develop" &&
          "absolute inset-x-0 top-0 z-(--z-sheet) h-[calc(3.5rem+env(safe-area-inset-top))] border-b-0 bg-panel pt-[calc(0.5rem+env(safe-area-inset-top))] md:static md:h-12 md:border-b md:bg-toolbar  md:pt-0"
      )}
    >
      {/* Left: the project menu (logo + name): Import photos, Write sidecars, Close project. */}
      <div className="flex min-w-0 items-center gap-2 max-md:flex-1">
        {/* The catalog panel's toggle (desktop Library). A phone opens the catalog with the edge swipe. */}
        {view !== "develop" && (
          <IconTooltip
            label={sidebarOpen ? t("shell.top-navbar.collapse-sidebar") : t("shell.top-navbar.expand-sidebar")}
          >
            <Button
              variant="text"
              size="small"
              className="hidden md:inline-flex"
              label={sidebarOpen ? t("shell.top-navbar.collapse-sidebar") : t("shell.top-navbar.expand-sidebar")}
              onClick={toggleSidebar}
              icon={sidebarOpen ? <PanelLeftClose aria-hidden="true" /> : <PanelLeft aria-hidden="true" />}
            />
          </IconTooltip>
        )}
        {/* A phone's child screen (Develop) has a way back to Library to the left of the logo; Library has none. */}
        {view === "develop" && (
          <IconTooltip label={t("common.back")}>
            <Button
              variant="text"
              size="small"
              className="-ml-1 md:hidden"
              label={t("common.back")}
              onClick={() => setView("library")}
              icon={<ArrowLeft aria-hidden="true" />}
            />
          </IconTooltip>
        )}
        {/* Phone Develop shows only the way back (design guide TopBar, user decision 2026-12-13): the icons need the room. */}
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
                {projectName && (
                  <span className="min-w-0 truncate text-sm font-medium leading-5">{projectName}</span>
                )}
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
      </div>

      {/* Centre: Library | Develop — desktop only. Mobile Develop has a back
          button on the left instead, and mobile Library has no tab switcher at
          all (UID §8.2). */}
      <Tabs
        value={view === "develop" ? "develop" : "library"}
        onValueChange={handleModeChange}
        className="hidden shrink-0 md:block"
      >
        <TabsList aria-label={t("shell.top-navbar.application-mode")}>
          <TabsTrigger value="library" className="text-xs">
            {t("shell.top-navbar.library")}
          </TabsTrigger>
          <TabsTrigger value="develop" disabled={!activeImageId} className="text-xs">
            {t("common.develop")}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Right, in the design guide's order: phone activity, undo/redo (Develop), Close project, Help,
          Settings (they never move, WCAG 3.2.6), then the one primary action. */}
      <div className="flex shrink-0 items-center justify-end max-md:ml-auto md:justify-self-end md:gap-1">
        <SaveStatusIndicator />
        {NavbarActions && (
          <Suspense fallback={<NavbarActionsFallback />}>
            {/* Loaded on demand: fades in instead of popping in when its code arrives. */}
            <span className="animate-fade-in flex items-center md:gap-1">
              <NavbarActions />
            </span>
          </Suspense>
        )}
        {/* Phone layout (Library and Develop): the project menu already holds Close project, so no separate button
            (design guide TopBar); Develop reaches it through Back. */}
        {projectName && (
          <Button
            variant="text"
            size="small"
            className="max-md:hidden"
            prependIcon={<X aria-hidden="true" />}
            onClick={closeProject}
          >
            <span className="sr-only md:not-sr-only">{t("shell.top-navbar.close-project")}</span>
          </Button>
        )}
        <span className="inline-flex">
          <DropdownMenu>
            <IconTooltip label={t("common.help")}>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="text"
                    size="small"
                    label={t("common.help")}
                    data-preload="shortcuts-help diagnostics"
                    icon={<CircleHelp />}
                  />
                }
              />
            </IconTooltip>
            <DropdownMenuContent align="end">
              {hasModal("shortcuts-help") && (
                <DropdownMenuItem className="hidden md:flex" onSelect={() => openModal("shortcuts-help")}>
                  {t("common.keyboard-shortcuts")}
                  <DropdownMenuShortcut>?</DropdownMenuShortcut>
                </DropdownMenuItem>
              )}
              {hasModal("suite-workflow") && (
                <DropdownMenuItem onSelect={() => openModal("suite-workflow")}>
                  {t("common.suite-workflow")}
                </DropdownMenuItem>
              )}
              {hasModal("diagnostics") && (
                <DropdownMenuItem onSelect={() => openModal("diagnostics")}>
                  {t("common.copy-diagnostics")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => openModal("settings", { section: "about" })}>
                {t("common.about-app")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
        <IconTooltip label={t("common.settings")}>
          <Button
            variant="text"
            size="small"
            label={t("common.settings")}
            data-preload="settings"
            onClick={() => openModal("settings")}
            icon={<Settings />}
          />
        </IconTooltip>
        {/* Phone Library: import sits next to Export as an icon; a desktop has the labelled button. */}
        {view === "library" && (
          <>
            <IconTooltip label={t("common.import-photos")}>
              <Button
                variant="text"
                size="small"
                className="md:hidden"
                label={t("common.import-photos")}
                onClick={() => openModal("import")}
                icon={<ImagePlus aria-hidden="true" />}
              />
            </IconTooltip>
            <Button
              variant="outlined"
              size="small"
              className="ml-1 hidden md:inline-flex"
              onClick={() => openModal("import")}
              prependIcon={<ImagePlus aria-hidden="true" />}
            >
              {t("common.import-photos")}
            </Button>
          </>
        )}
        {/* Phone: an icon like the other buttons; the desktop keeps the labelled primary button. */}
        <IconTooltip label={t("common.export")}>
          <Button
            variant="text"
            size="small"
            className="md:hidden"
            label={t("common.export")}
            onClick={() => openModal("export")}
            disabled={!hasSelection && !activeImageId}
            icon={<Download aria-hidden="true" />}
          />
        </IconTooltip>
        <Button
          variant="flat"
          color="accent"
          size="small"
          className="ml-2 hidden md:inline-flex"
          onClick={() => openModal("export")}
          disabled={!hasSelection && !activeImageId}
          prependIcon={<Download aria-hidden="true" />}
        >
          {t("common.export")}
        </Button>
      </div>
    </header>
  )
}
