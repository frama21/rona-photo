import { useAppStore } from "@/shared/store"
import { DESKTOP_QUERY } from "@/shared/config/breakpoints"
import { CatalogSidebar } from "../sidebar"
import { ImageGrid } from "../grid"
import { LibrarySelectionBar } from "./LibrarySelectionBar"
import { CompareView } from "@/features/compare"
import { MetadataPanel } from "@/features/metadata"
import { ImportDialog } from "@/features/import"
import { ExportDialog } from "@/features/export"
import { ProjectBanners, TopNavbar, StatusBar } from "@/features/shell"
import { SettingsDialog } from "@/features/settings"
import { ShortcutsHelpDialog } from "@/features/shortcuts"
import { DiagnosticsDialog } from "@/features/diagnostics"
import { EnhancementDialog } from "@/features/ai"
import { useEdgeSwipe } from "@/shared/hooks/use-edge-swipe"
import { useT } from "@/shared/i18n"

/**
 * Library screen: sidebar + grid/compare + metadata panel (UID §7.1).
 *
 * No filmstrip here by product decision: the grid already shows every photo,
 * so a filmstrip would duplicate it and cost vertical space. It lives in
 * Develop, where the viewer fills the screen and you still need to switch
 * photos. (UID §7.1 draws one here; the deviation is deliberate.)
 */
export function LibraryPage() {
  const t = useT()

  const catalogView = useAppStore(s => s.catalog.view)
  const librarySelectionMode = useAppStore(s => s.ui.librarySelectionMode)

  // Edge swipe from the left opens the catalog drawer on mobile (UID §8.4).
  useEdgeSwipe(() => {
    if (window.matchMedia(DESKTOP_QUERY).matches) return
    useAppStore.getState().ui.setMobileSidebarOpen(true)
  })

  return (
    <div className="animate-develop flex h-full flex-col bg-background text-foreground">
      <TopNavbar />
      <ProjectBanners />

      <div className="relative flex min-h-0 flex-1">
        <CatalogSidebar />

        <main
          id="main-content"
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          aria-label={t("library.library-page.photo-library")}
        >
          {catalogView === "compare" ? <CompareView /> : <ImageGrid />}
        </main>

        <MetadataPanel />
      </div>

      {librarySelectionMode && <LibrarySelectionBar />}
      <StatusBar />

      <ImportDialog />
      <ExportDialog />
      <SettingsDialog />
      <ShortcutsHelpDialog />
      <DiagnosticsDialog />
      <EnhancementDialog />
    </div>
  )
}
