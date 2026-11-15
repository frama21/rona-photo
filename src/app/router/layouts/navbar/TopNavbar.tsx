/** Top bar (UID §5.2, design guide TopBar): logo and project, Library | Develop, Close project, suite switcher, Help, Settings, Export. */
import { Suspense } from "react"
import { ArrowLeft, CircleHelp, Download, ImagePlus, Settings, X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import {
  RonaMark,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
  IconTooltip,
  Skeleton,
  SuiteSwitcher,
  Tabs,
  TabsList,
  TabsTrigger
} from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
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
import { routeForView } from "../../helpers/route.helper"

export function TopNavbar() {
  const t = useT()

  const view = useAppStore(s => s.ui.view)
  const setView = useAppStore(s => s.ui.setView)
  const projectName = useAppStore(s => s.catalog.projectName)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const hasSelection = useAppStore(s => s.catalog.selectedImageIds.length > 0)
  const openModal = useAppStore(s => s.ui.openModal)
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

  return (
    <header
      className={cn(
        // The iOS home-screen app draws under the status bar (black-translucent), so every navbar starts below it, plus a little breathing room.
        // Installed on desktop with Window Controls Overlay, it is also the window's title bar (globals.css).
        "[view-transition-name:navbar] flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-3 border-b border-panel-border bg-toolbar pt-[calc(0.5rem+env(safe-area-inset-top))] titlebar-inset titlebar-drag md:h-12 md:pt-0",
        // Mobile Develop: transparent, floating over the full-screen photo, with a soft scrim and a thin outline around
        // every icon so they read on any image; below the status bar in a home-screen install (UID §8.2). The outline is
        // the icon's opposite: white around the dark icons of the light theme (a black one thickened and blurred them),
        // black around the light icons of the dark theme. No border at all: a transparent border still showed the scrim
        // repeating under it as a line.
        view === "develop" &&
          "absolute inset-x-0 top-0 z-(--z-sheet) h-[calc(3.5rem+env(safe-area-inset-top))] border-b-0 bg-panel pt-[calc(0.5rem+env(safe-area-inset-top))] md:static md:h-12 md:border-b md:bg-toolbar  md:pt-0"
      )}
    >
      {/* Left: Back (phone Develop), the logo and the project: its name and, when known, its path. The name is not a menu. */}
      <div className="flex min-w-0 items-center gap-2">
        {view === "develop" && (
          <IconTooltip label={t("common.back")}>
            <Button
              variant="text"
              size="small"
              className="md:hidden"
              label={t("common.back")}
              onClick={() => setView("library")}
              icon={<ArrowLeft />}
            />
          </IconTooltip>
        )}
        <div className={cn("min-w-0 items-center gap-2", view === "develop" ? "hidden md:flex" : "flex")}>
          <RonaMark size={24} className="hidden shrink-0 md:block" />
          {projectName && (
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium leading-5">{projectName}</span>
            </div>
          )}
        </div>
      </div>

      {/* Centre: Library | Develop — desktop only. Mobile Develop has a back
          button on the left instead, and mobile Library has no tab switcher at
          all (UID §8.2). */}
      <Tabs
        value={view === "develop" ? "develop" : "library"}
        onValueChange={handleModeChange}
        className="mx-auto hidden shrink-0 md:block"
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

      {/* Right, in the design guide's order: phone activity, undo/redo (Develop), Close project, the suite switcher, Help,
          Settings (they never move, WCAG 3.2.6), then the one primary action. */}
      <div className="flex shrink-0 items-center justify-end gap-1 max-md:flex-1">
        <SaveStatusIndicator />
        {NavbarActions && (
          <Suspense fallback={<NavbarActionsFallback />}>
            {/* Loaded on demand: fades in instead of popping in when its code arrives. */}
            <span className="animate-fade-in flex items-center gap-1">
              <NavbarActions />
            </span>
          </Suspense>
        )}
        {projectName && (
          <Button variant="text" size="small" prependIcon={<X aria-hidden="true" />} onClick={closeProject}>
            <span className="sr-only md:not-sr-only">{t("shell.top-navbar.close-project")}</span>
          </Button>
        )}
        <SuiteSwitcher current="rona" className="hidden md:inline-flex" />
        <span className="hidden md:inline-flex">
          <DropdownMenu>
            <IconTooltip label={t("common.help")}>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="text"
                    size="small"
                    label={t("common.help")}
                    data-preload="shortcuts-help"
                    icon={<CircleHelp />}
                  />
                }
              />
            </IconTooltip>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="hidden md:flex" onSelect={() => openModal("shortcuts-help")}>
                {t("common.keyboard-shortcuts")}
                <DropdownMenuShortcut>?</DropdownMenuShortcut>
              </DropdownMenuItem>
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
        {/* Mobile Library: import sits next to Export as an icon (desktop has it in the grid toolbar). */}
        {view === "library" && (
          <Button
            variant="text"
            size="small"
            className="md:hidden"
            label={t("common.import-photos")}
            onClick={() => openModal("import")}
            icon={<ImagePlus />}
          />
        )}
        {/* Mobile: an icon like the other buttons; desktop: the one primary action, the only coloured button. */}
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
