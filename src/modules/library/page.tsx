import { useAppStore } from "@/app/stores"
import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import { CatalogSidebar } from "./components/sidebar/CatalogSidebar"
import { ImageGrid } from "./components/grid/ImageGrid"
import { LibrarySelectionBar } from "./components/LibrarySelectionBar"
import { CompareView } from "./components/compare/CompareView"
import { MetadataPanel } from "./components/metadata-panel/MetadataPanel"
import { useEdgeSwipe } from "@/shared/hooks/use-edge-swipe.hook"
import { useT } from "@/shared/i18n"
import { useLibraryUiStore } from "./stores/library-ui.store"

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
  const librarySelectionMode = useLibraryUiStore(s => s.selectionMode)

  // Edge swipe from the left opens the catalog drawer on mobile (UID §8.4).
  useEdgeSwipe(() => {
    if (window.matchMedia(DESKTOP_QUERY).matches) return
    useLibraryUiStore.getState().setMobileSidebarOpen(true)
  })

  return (
    <>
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
    </>
  )
}
