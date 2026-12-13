import { useEffect } from "react"
import { Images, X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button, IconTooltip } from "@/shared/components/ui"
import { CollectionsSection } from "./CollectionsSection"
import { FiltersSection } from "./FiltersSection"
import { KeywordsSection } from "./KeywordsSection"
import { RowButton, SectionHeader } from "./parts"
import { SmartCollectionsSection } from "./SmartCollectionsSection"
import { useT } from "@/shared/i18n"
import { useLibraryUiStore } from "../../stores/library-ui.store"
import { useCloseDrawerOnBack } from "../../hooks/use-close-drawer-on-back.hook"

/** Left sidebar: catalog tree, collections, smart collections, keywords, filters (UID §7.1). */
export function CatalogSidebar() {
  const t = useT()

  const sidebarOpen = useAppStore(s => s.ui.sidebarOpen)
  const mobileOpen = useLibraryUiStore(s => s.mobileSidebarOpen)
  const setMobileSidebarOpen = useLibraryUiStore(s => s.setMobileSidebarOpen)
  useCloseDrawerOnBack()
  // Escape closes the phone drawer (a modal dialog: the key must not leave it open).
  useEffect(() => {
    if (!mobileOpen) return
    /**
     * Closes the drawer on Escape.
     * @param e - The key event.
     */
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setMobileSidebarOpen(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [mobileOpen, setMobileSidebarOpen])
  const imageCount = useAppStore(s => s.catalog.images.length)
  const collectionId = useAppStore(s => s.catalog.filter.collectionId)
  const smartCollectionId = useAppStore(s => s.catalog.filter.smartCollectionId)
  const setFilter = useAppStore(s => s.catalog.setFilter)

  if (!sidebarOpen && !mobileOpen) return null

  const allPhotosActive = !collectionId && !smartCollectionId

  /**
   * Apply a catalog/collection filter and, on mobile, close the drawer so the
   *  result is visible immediately. Filters (rating/labels) keep it open.
   * @param updates - The filter changes.
   */
  const navFilter = (updates: Parameters<typeof setFilter>[0]) => {
    setFilter(updates)
    if (mobileOpen) setMobileSidebarOpen(false)
  }

  /**
   * The sections; the drawer already names itself "Catalog" in its header, so it skips the repeated first heading.
   * @param inDrawer - True inside the phone drawer.
   * @returns The sidebar body.
   */
  const sidebarBody = (inDrawer: boolean) => (
    <div className="flex flex-col [&>*]:border-b [&>*]:border-border [&>*]:py-3 [&>*:last-child]:border-b-0">
      <section>
        {!inDrawer && <SectionHeader title={t("common.catalog")} />}
        <RowButton
          active={allPhotosActive}
          count={imageCount}
          onClick={() => navFilter({ collectionId: null, smartCollectionId: null })}
        >
          <span className="inline-flex items-center gap-2">
            <Images aria-hidden className="h-3.5 w-3.5 shrink-0" />
            {t("common.all-photos")}
          </span>
        </RowButton>
      </section>
      <CollectionsSection activeCollectionId={collectionId} onFilter={navFilter} />
      <SmartCollectionsSection activeSmartId={smartCollectionId} onFilter={navFilter} />
      <KeywordsSection />
      <FiltersSection />
    </div>
  )

  return (
    <>
      {/* Desktop: a collapsible static column (collapse toggle lives in the
          navbar). Hidden entirely on mobile, where the drawer below takes over. */}
      {sidebarOpen && (
        <aside
          aria-label={t("library.catalog-sidebar.catalog-sidebar")}
          className="animate-panel-in [view-transition-name:left-panel] hidden w-60 shrink-0 flex-col overflow-y-auto [scrollbar-gutter:stable_both-edges] border-r border-border bg-surface md:flex"
        >
          {sidebarBody(false)}
        </aside>
      )}

      {/* Mobile: a slide-in drawer with its own header + close, dismissed by the
          backdrop. Always starts closed (mobileSidebarOpen is never persisted). */}
      {mobileOpen && (
        <div // NOSONAR: custom drawer (backdrop button + slide-in aside); a native <dialog> changes its layering
          className="md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t("common.catalog")}
        >
          <button
            type="button"
            aria-label={t("library.catalog-sidebar.close-catalog")}
            className="animate-fade-in fixed inset-0 z-(--z-sheet) bg-(--scrim)"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="animate-drawer-in fixed inset-y-0 left-0 z-(--z-sheet) flex w-[min(20rem,85vw)] flex-col border-r border-panel-border bg-panel shadow-xl">
            <header className="flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center justify-between border-b border-panel-border px-4 pt-[env(safe-area-inset-top)]">
              <span className="text-sm font-semibold text-foreground">{t("common.catalog")}</span>
              <IconTooltip label={t("library.catalog-sidebar.close-catalog")}>
                <Button
                  variant="text"
                  size="small"
                  label={t("library.catalog-sidebar.close-catalog")}
                  onClick={() => setMobileSidebarOpen(false)}
                  icon={<X aria-hidden className="size-4!" />}
                />
              </IconTooltip>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges] pb-[env(safe-area-inset-bottom)]">
              {sidebarBody(true)}
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
