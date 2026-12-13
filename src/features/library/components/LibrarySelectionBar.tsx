/** Mobile Library bottom action bar (<md; UID §8.1): Remove / Copy Edit / Paste Edit for the current multi-select. */

import { confirmDialog } from "@/shared/components/ui"
import { ClipboardPaste, Copy, Trash2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import { useLibraryUiStore } from "../stores/library-ui.store"
import type { ActionDef } from "@/features/library/types/library-selection-bar.types"
import { showAction } from "@/shared/components/ActionHud"
import { removeWithUndo } from "@/shared/services/catalog"

export function LibrarySelectionBar() {
  const selectionMode = useLibraryUiStore(s => s.selectionMode)
  const t = useT()
  const selectedImageIds = useAppStore(s => s.catalog.selectedImageIds)
  const images = useAppStore(s => s.catalog.images)
  const copiedEditSettings = useAppStore(s => s.catalog.copiedEditSettings)

  const selectedImages = images.filter(img => selectedImageIds.includes(img.id))
  // Copy needs exactly one source that has actually been edited (nothing to copy from a pure photo).
  const canCopy = selectedImages.length === 1 && selectedImages[0].processed
  // Paste only needs something in the clipboard — it overwrites the target regardless of its own edit state.
  const canPaste = copiedEditSettings !== null && selectedImageIds.length >= 1

  /** Removes the selected photos from the catalog after a confirmation. */
  const handleRemove = async (): Promise<void> => {
    if (selectedImageIds.length === 0) return
    const message =
      selectedImageIds.length > 1
        ? t("metadata.photo-menu-items.confirm-remove-many", { count: selectedImageIds.length })
        : t("metadata.photo-menu-items.confirm-remove-one", { name: selectedImages[0]?.fileName ?? "" })
    const description = t("library.selection-bar.confirm-remove-description")
    if (
      !(await confirmDialog({ title: message, description, confirmLabel: t("common.remove"), destructive: true }))
    )
      return
    const st = useAppStore.getState()
    removeWithUndo(selectedImageIds)
    st.catalog.clearSelection()
    useLibraryUiStore.getState().setSelectionMode(false)
  }

  const actions: ActionDef[] = [
    {
      labelKey: "library.selection-bar.remove",
      icon: Trash2,
      destructive: true,
      disabled: selectedImageIds.length === 0,
      onClick: handleRemove
    },
    {
      labelKey: "library.selection-bar.copy-edit",
      icon: Copy,
      disabled: !canCopy,
      onClick: () => {
        useAppStore.getState().catalog.copyEditSettings(selectedImageIds[0])
        showAction(t("library.selection-bar.edit-copied"))
      }
    },
    {
      labelKey: "library.selection-bar.paste-edit",
      icon: ClipboardPaste,
      disabled: !canPaste,
      onClick: () => {
        useAppStore.getState().catalog.pasteEditSettings(selectedImageIds)
        showAction(t("library.selection-bar.edit-pasted", { count: selectedImageIds.length }))
      }
    }
  ]

  if (!selectionMode) return null
  return (
    <div className="animate-selectbar-up flex h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0 items-center justify-center gap-1 border-t border-panel-border bg-toolbar pb-[env(safe-area-inset-bottom)] md:hidden">
      {actions.map(action => {
        const Icon = action.icon
        return (
          <button
            key={action.labelKey}
            type="button"
            disabled={action.disabled}
            onClick={action.onClick}
            className={cn(
              "flex h-11 min-w-16 flex-col items-center justify-center gap-0.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-[color,background-color,scale] duration-(--dur-base) active:scale-95 disabled:pointer-events-none disabled:opacity-40",
              !action.disabled && "hover:bg-surface-hover hover:text-foreground",
              action.destructive && "text-status-error"
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {t(action.labelKey)}
          </button>
        )
      })}
    </div>
  )
}
