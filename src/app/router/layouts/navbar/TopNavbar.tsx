/** Top bar (UID §5.2, design guide TopBar): logo and project (its menu holds Close project), Library | Develop, Help, Settings,
 * Export. */
import "@/app/modals/services/modal-registry.service"
import { Suspense } from "react"
import { ArrowLeft, CircleHelp, Download, ImagePlus, PanelLeft, PanelLeftClose, Settings } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button, IconTooltip, Skeleton, Tabs, TabsList, TabsTrigger } from "@/shared/components/ui"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { routeForView } from "../../helpers"
import { ProjectMenu } from "./ProjectMenu"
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

export function TopNavbar() {
  const t = useT()

  const view = useAppStore(s => s.ui.view)
  const setView = useAppStore(s => s.ui.setView)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const hasSelection = useAppStore(s => s.catalog.selectedImageIds.length > 0)
  const openModal = useAppStore(s => s.ui.openModal)
  const sidebarOpen = useAppStore(s => s.ui.sidebarOpen)
  const toggleSidebar = useAppStore(s => s.ui.toggleSidebar)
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
        <ProjectMenu />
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

      {/* Right, in the design guide's order: phone activity, undo/redo (Develop), Help,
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
        {/* No separate Close project button: the project menu holds it (design guide TopBar, RONA 2026-12-14). */}
        {/* Help: desktop only, opens Settings on Shortcuts (design guide TopBar, RONA 2026-12-14); About, diagnostics and
            the suite workflow live in Settings > About. */}
        <span className="inline-flex max-md:hidden">
          <IconTooltip label={t("common.keyboard-shortcuts")}>
            <Button
              variant="text"
              size="small"
              label={t("common.keyboard-shortcuts")}
              aria-haspopup="dialog"
              data-preload="settings"
              onClick={() => openModal("settings", { section: "shortcuts" })}
              icon={<CircleHelp />}
            />
          </IconTooltip>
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
