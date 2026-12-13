import { CatalogSidebar } from "../components/sidebar/CatalogSidebar"
import { LibraryEdgeSwipe } from "../components/LibraryEdgeSwipe"
import { LibraryMain } from "../components/LibraryMain"
import { LibrarySelectionBar } from "../components/LibrarySelectionBar"
import { MetadataPanel } from "../components/MetadataPanel/MetadataPanel"

/**
 * Library screen: sidebar + grid/compare + metadata panel (UID §7.1). Composition only.
 *
 * No filmstrip here by product decision: the grid already shows every photo,
 * so a filmstrip would duplicate it and cost vertical space. It lives in
 * Develop, where the viewer fills the screen and you still need to switch
 * photos. (UID §7.1 draws one here; the deviation is deliberate.)
 */
export function LibraryPage() {
  return (
    <>
      <LibraryEdgeSwipe />
      <div className="relative flex min-h-0 flex-1">
        <CatalogSidebar />
        <LibraryMain />
        <MetadataPanel />
      </div>
      <LibrarySelectionBar />
    </>
  )
}
