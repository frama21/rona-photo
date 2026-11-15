import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import { ShortcutLegend } from "@/shared/components/shortcut-legend/ShortcutLegend"
import { CompareView } from "./compare/CompareView"
import { ImageGrid } from "./grid/ImageGrid"

/** The photo area: the grid, or Compare when that view is on. */
export function LibraryMain() {
  const t = useT()
  const catalogView = useAppStore(s => s.catalog.view)
  return (
    <main
      id="main-content"
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      aria-label={t("library.library-page.photo-library")}
    >
      {catalogView === "compare" ? <CompareView /> : <ImageGrid />}
      <ShortcutLegend screen="library" />
    </main>
  )
}
