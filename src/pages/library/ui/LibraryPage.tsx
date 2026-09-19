import { useAppStore } from "@shared/store"
import { CatalogSidebar } from "@widgets/catalog-sidebar"
import { ImageGrid } from "@widgets/image-grid"
import { CompareView } from "@widgets/compare-view"
import { MetadataPanel } from "@widgets/metadata-panel"
import { ImportDialog } from "@widgets/import-dialog"
import { ExportDialog } from "@widgets/export-dialog"
import { TopNavbar } from "@widgets/top-navbar"
import { StatusBar } from "@widgets/status-bar"
import { SettingsDialog } from "@pages/settings"
import { ShortcutsHelpDialog } from "@features/shortcuts"
import { EnhancementDialog } from "@features/ai-enhance"
import { useEdgeSwipe } from "@shared/lib/use-edge-swipe"

/**
 * Library screen: sidebar + grid/compare + metadata panel (UID §7.1).
 *
 * No filmstrip here by product decision: the grid already shows every photo,
 * so a filmstrip would duplicate it and cost vertical space. It lives in
 * Develop, where the viewer fills the screen and you still need to switch
 * photos. (UID §7.1 draws one here; the deviation is deliberate.)
 */
export function LibraryPage() {
  const catalogView = useAppStore(s => s.catalog.view)

  // Edge swipe from the left opens the catalog drawer on mobile (UID §8.4).
  useEdgeSwipe(() => {
    if (window.matchMedia("(min-width: 768px)").matches) return
    useAppStore.getState().ui.setMobileSidebarOpen(true)
  })

  return (
    <div className="animate-develop flex h-dvh flex-col bg-background text-foreground">
      <TopNavbar />

      <div className="relative flex min-h-0 flex-1">
        <CatalogSidebar />

        <main id="main-content" className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="Photo library">
          {catalogView === "compare" ? <CompareView /> : <ImageGrid />}
        </main>

        <MetadataPanel />
      </div>

      <StatusBar />

      <ImportDialog />
      <ExportDialog />
      <SettingsDialog />
      <ShortcutsHelpDialog />
      <EnhancementDialog />
    </div>
  )
}
