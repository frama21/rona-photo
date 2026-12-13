import { Copy, Trash2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button, SelectionBar, confirmDialog } from "@/shared/components/ui"
import { showAction } from "@/shared/components/action-hud"
import { removeWithUndo } from "@/shared/services/catalog"
import { useT } from "@/shared/i18n"

/** Desktop: the selection bar over the grid (design guide, SelectionBar): Copy edit and Remove (Export is the top bar's: it exports the selection). Phones use the bottom action bar. */
export function LibraryDesktopSelectionBar() {
  const t = useT()
  const selectedIds = useAppStore(s => s.catalog.selectedImageIds)
  const images = useAppStore(s => s.catalog.images)
  if (selectedIds.length === 0) return null

  const selected = images.filter(img => selectedIds.includes(img.id))
  // Copy needs exactly one source that has actually been edited.
  const canCopy = selected.length === 1 && selected[0].processed

  /** Removes the selected photos from the catalog after a confirmation. */
  const remove = async (): Promise<void> => {
    const message =
      selectedIds.length > 1
        ? t("metadata.photo-menu-items.confirm-remove-many", { count: selectedIds.length })
        : t("metadata.photo-menu-items.confirm-remove-one", { name: selected[0]?.fileName ?? "" })
    const description = t("library.selection-bar.confirm-remove-description")
    if (
      !(await confirmDialog({ title: message, description, confirmLabel: t("common.remove"), destructive: true }))
    )
      return
    removeWithUndo(selectedIds)
    useAppStore.getState().catalog.clearSelection()
  }

  return (
    <div className="hidden md:block">
      <SelectionBar count={selectedIds.length} onCancel={() => useAppStore.getState().catalog.clearSelection()}>
        <Button
          variant="outlined"
          size="small"
          disabled={!canCopy}
          prependIcon={<Copy aria-hidden="true" />}
          onClick={() => {
            useAppStore.getState().catalog.copyEditSettings(selectedIds[0])
            showAction(t("library.selection-bar.edit-copied"))
          }}
        >
          {t("library.selection-bar.copy-edit")}
        </Button>
        <Button
          variant="outlined"
          size="small"
          className="text-status-error"
          prependIcon={<Trash2 aria-hidden="true" />}
          onClick={() => void remove()}
        >
          {t("library.selection-bar.remove")}
        </Button>
      </SelectionBar>
    </div>
  )
}
