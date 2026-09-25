/** Top navigation bar (UID §5.2): logo, mode switcher, search, status, actions. */
import {
  ArrowLeft,
  ChevronDown,
  CircleHelp,
  Download,
  FileDown,
  ImagePlus,
  Info,
  PanelLeft,
  PanelLeftClose,
  Redo2,
  Settings,
  SplitSquareHorizontal,
  Undo2
} from "lucide-react"
import { useAppStore } from "@/app/stores"
import { writeSidecar } from "@/app/stores/catalog/services"
import {
  LumenMark,
  LumenWordmark,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconTooltip,
  Tabs,
  TabsList,
  TabsTrigger,
  Toggle,
  toast
} from "@/shared/components/ui"
import { cn } from "@/shared/lib/cn"
import { useT } from "@/shared/i18n"
import { SaveStatusIndicator } from "./SaveStatusIndicator"

/** Develop-only actions: undo, redo, before/after. */
function EditActions() {
  const t = useT()

  /**
   * The record of the photo being edited.
   * @param s - The store state.
   * @returns The record, or undefined.
   */
  const editing = (s: ReturnType<typeof useAppStore.getState>) =>
    s.catalog.images.find(i => i.id === s.editor.editingImageId)
  const canUndo = useAppStore(s => (editing(s)?.historyIndex ?? -1) >= 0)
  const canRedo = useAppStore(s => {
    const img = editing(s)
    return !!img && img.historyIndex < img.history.length - 1
  })
  const beforeAfter = useAppStore(s => s.editor.beforeAfter)
  const { undo, redo, setBeforeAfter } = useAppStore.getState().editor
  return (
    <>
      <IconTooltip label={t("common.undo")}>
        <Button variant="ghost" size="icon" aria-label={t("common.undo")} disabled={!canUndo} onClick={undo}>
          <Undo2 />
        </Button>
      </IconTooltip>
      <IconTooltip label={t("common.redo")}>
        <Button variant="ghost" size="icon" aria-label={t("common.redo")} disabled={!canRedo} onClick={redo}>
          <Redo2 />
        </Button>
      </IconTooltip>
      {/* Mobile has no separate toggle: holding the canvas already previews the original (UID §8.2). */}
      <Toggle
        aria-label={t("shell.top-navbar.before-after")}
        title={t("shell.top-navbar.before-after-2")}
        pressed={beforeAfter}
        onPressedChange={setBeforeAfter}
        className="hidden size-8 p-0 md:inline-flex"
      >
        <SplitSquareHorizontal aria-hidden="true" />
      </Toggle>
    </>
  )
}

export function TopNavbar() {
  const t = useT()

  const view = useAppStore(s => s.ui.view)
  const setView = useAppStore(s => s.ui.setView)
  const sidebarOpen = useAppStore(s => s.ui.sidebarOpen)
  const toggleSidebar = useAppStore(s => s.ui.toggleSidebar)
  const projectName = useAppStore(s => s.catalog.projectName)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const hasSelection = useAppStore(s => s.catalog.selectedImageIds.length > 0)
  const openModal = useAppStore(s => s.ui.openModal)
  const setMobilePhotoInfoOpen = useAppStore(s => s.ui.setMobilePhotoInfoOpen)

  /**
   * Switches between Library and Develop.
   * @param mode - The tab's value.
   */
  const handleModeChange = (mode: string) => {
    if (mode === "develop") {
      if (!activeImageId) return
      useAppStore.getState().editor.openInEditor(activeImageId)
      setView("develop")
    } else if (mode === "library") {
      setView("library")
    }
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
    const ids =
      catalog.selectedImageIds.length > 0
        ? catalog.selectedImageIds
        : catalog.activeImageId
          ? [catalog.activeImageId]
          : []
    const records = catalog.images.filter(img => ids.includes(img.id))
    if (records.length === 0) {
      toast({ type: "info", title: t("shell.top-navbar.no-photos-selected") })
      return
    }
    let written = 0
    for (const record of records) {
      if (await writeSidecar(record)) written++
    }
    if (written > 0) {
      toast({
        type: "success",
        title: t("shell.top-navbar.sidecars-written", { count: written })
      })
    } else {
      toast({ type: "error", title: t("shell.top-navbar.no-sidecars-written") })
    }
  }

  // Persistence flushes a pending save itself when the open project changes (app/persistence).
  /** Closes the project and returns to Welcome. */
  const closeProject = () => {
    useAppStore.getState().catalog.closeProject()
    setView("welcome")
  }

  return (
    <header
      className={cn(
        // The iOS home-screen app draws under the status bar (black-translucent), so every navbar starts below it, plus a little breathing room.
        // Installed on desktop with Window Controls Overlay, it is also the window's title bar (globals.css).
        "flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-3 border-b border-panel-border bg-toolbar pt-[calc(0.5rem+env(safe-area-inset-top))] titlebar-inset titlebar-drag md:h-12 md:pt-0",
        // Mobile Develop: transparent, floating over the full-screen photo, with a soft scrim and a thin outline around
        // every icon so they read on any image; below the status bar in a home-screen install (UID §8.2). The outline is
        // the icon's opposite: white around the dark icons of the light theme (a black one thickened and blurred them),
        // black around the light icons of the dark theme. No border at all: a transparent border still showed the scrim
        // repeating under it as a line.
        view === "develop" &&
          "absolute inset-x-0 top-0 z-30 h-[calc(3.5rem+env(safe-area-inset-top))] border-b-0 bg-transparent bg-linear-to-b from-panel/70 to-transparent pt-[calc(0.5rem+env(safe-area-inset-top))] [&_svg]:[filter:drop-shadow(0_0_1px_var(--color-white))_drop-shadow(0_0_1px_var(--color-white))] dark:[&_svg]:[filter:drop-shadow(0_0_1px_var(--color-black))_drop-shadow(0_0_1px_var(--color-black))] md:static md:h-12 md:border-b md:bg-toolbar md:bg-none md:pt-0 md:[&_svg]:[filter:none] md:dark:[&_svg]:[filter:none]"
      )}
    >
      {/* Left: catalog drawer / sidebar toggle (Library) and the project menu (mark + name) */}
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {/* Mobile Library has no hamburger — the catalog drawer is still reachable via edge-swipe (UID §8.4). */}
        {view !== "develop" && (
          <IconTooltip
            label={sidebarOpen ? t("shell.top-navbar.collapse-sidebar") : t("shell.top-navbar.expand-sidebar")}
          >
            <Button
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex"
              aria-label={
                sidebarOpen ? t("shell.top-navbar.collapse-sidebar") : t("shell.top-navbar.expand-sidebar")
              }
              onClick={toggleSidebar}
            >
              {sidebarOpen ? <PanelLeftClose /> : <PanelLeft />}
            </Button>
          </IconTooltip>
        )}
        {view === "develop" && (
          <IconTooltip label={t("common.back")}>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label={t("common.back")}
              onClick={() => setView("library")}
            >
              <ArrowLeft />
            </Button>
          </IconTooltip>
        )}
        <span className={view === "develop" ? "hidden md:inline-flex" : undefined}>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  className="min-w-0 gap-2 px-2"
                  aria-label={t("shell.top-navbar.project-menu")}
                >
                  <LumenMark size={22} className="hidden shrink-0 md:block" />
                  <LumenWordmark height={14} className="hidden shrink-0 md:block" />
                  {projectName && (
                    <span className="min-w-0 truncate text-xs font-normal text-muted-foreground">
                      {projectName}
                    </span>
                  )}
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Button>
              }
            />
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => openModal("import")}>
                {t("shell.top-navbar.import-photos")}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={projectMode !== "directory"} onSelect={() => void handleWriteSidecars()}>
                <FileDown className="mr-2 size-4" aria-hidden="true" />
                {t("shell.top-navbar.write-sidecars-json-xmp")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={closeProject}>{t("shell.top-navbar.close-project")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
        <SaveStatusIndicator />
      </div>

      {/* Centre: Library | Develop — desktop only. Mobile Develop has a back
          button on the left instead, and mobile Library has no tab switcher at
          all (UID §8.2). */}
      <Tabs
        value={view === "develop" ? "develop" : "library"}
        onValueChange={handleModeChange}
        className="hidden md:block"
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

      {/* Right: undo, redo, before/after (Develop) · help, settings (never move, WCAG 3.2.6) · Export */}
      <div className="flex flex-1 items-center justify-end gap-1">
        {view === "develop" && <EditActions />}
        {view === "develop" && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("common.info")}
            className="md:hidden"
            onClick={() => setMobilePhotoInfoOpen(true)}
          >
            <Info />
          </Button>
        )}
        <span className="hidden md:inline-flex">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={t("common.help")}>
                  <CircleHelp />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openModal("shortcuts-help")}>
                {t("common.keyboard-shortcuts")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openModal("diagnostics")}>
                {t("common.copy-diagnostics")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => openModal("settings", { section: "about" })}>
                {t("welcome.welcome-page.about")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
        <IconTooltip label={t("common.settings")}>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("common.settings")}
            onClick={() => openModal("settings")}
          >
            <Settings />
          </Button>
        </IconTooltip>
        {/* Mobile Library: import sits next to Export (desktop keeps it in the project menu). */}
        {view === "library" && (
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={t("common.import-photos")}
            onClick={() => openModal("import")}
          >
            <ImagePlus />
          </Button>
        )}
        {/* Mobile: an icon like the other navbar buttons; desktop keeps the labelled primary button. */}
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label={t("common.export")}
          onClick={() => openModal("export")}
          disabled={!hasSelection && !activeImageId}
        >
          <Download aria-hidden="true" />
        </Button>
        <Button
          size="sm"
          className="ml-1 hidden md:inline-flex"
          onClick={() => openModal("export")}
          disabled={!hasSelection && !activeImageId}
        >
          <Download aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t("common.export")}</span>
        </Button>
      </div>
    </header>
  )
}
