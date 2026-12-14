import { RefreshCw, Zap } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button, SelectionBar } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/**
 * Develop's selection bar (design guide, SelectionBar): with several photos selected in the filmstrip it offers Sync
 * (apply this photo's edits to the rest) and Auto-sync (PRD FR-PRE-003; lit while armed, because every edit then lands
 * on the whole selection). Desktop only.
 */
export function DevelopSelectionBar() {
  const t = useT()
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)
  const openModal = useAppStore(s => s.ui.openModal)
  const autoSync = useAppStore(s => s.ui.autoSync)
  const setAutoSync = useAppStore(s => s.ui.setAutoSync)
  if (selectedCount < 2) return null
  return (
    <div className="hidden md:block">
      <SelectionBar count={selectedCount} onCancel={() => useAppStore.getState().catalog.clearSelection()}>
        <Button
          variant="tonal"
          color="accent"
          size="small"
          prependIcon={<RefreshCw aria-hidden="true" />}
          onClick={() => openModal("preset-sync")}
        >
          {t("develop.filmstrip.sync")}
        </Button>
        <Button
          variant={autoSync ? "tonal" : "outlined"}
          color={autoSync ? "accent" : "neutral"}
          size="small"
          aria-pressed={autoSync}
          title={t("develop.filmstrip.auto-sync-apply-each")}
          prependIcon={<Zap aria-hidden="true" />}
          onClick={() => setAutoSync(!autoSync)}
        >
          {t("develop.filmstrip.auto-sync")}
        </Button>
      </SelectionBar>
    </div>
  )
}
