import { useAppStore } from "@/app/stores"
import { Button, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useSyncSource } from "../hooks/use-sync-source.hook"

/**
 * Match Total Exposures (PRD FR-PRE-003) — an exposure offset derived from each camera's metering, not a settings
 * copy, so it stands apart from the panel checklist.
 */
export function MatchExposures() {
  const t = useT()
  const { activeImageId, source, targetIds } = useSyncSource()

  /** Matches the selected photos' exposure to the active photo and reports how many were skipped. */
  const handleMatchExposures = () => {
    if (!activeImageId || targetIds.length === 0) return
    const { matched, skipped } = useAppStore.getState().catalog.matchTotalExposures(activeImageId, targetIds)
    if (matched === 0) {
      toast({
        type: "warning",
        title: t("presets.sync-settings-dialog.could-not-match-exposures"),
        description: t("presets.sync-settings-dialog.matching-reads-shutter-aperture")
      })
      return
    }
    toast({
      type: "success",
      title: t("presets.sync-settings-dialog.exposure-matched", { count: matched }),
      description: skipped > 0 ? t("presets.sync-settings-dialog.skipped-no-exif", { count: skipped }) : undefined
    })
    useAppStore.getState().ui.setPresetSyncOpen(false)
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-foreground">
          {t("presets.sync-settings-dialog.match-total-exposures")}
        </p>
        <p className="text-xs text-muted-foreground">
          {t("presets.sync-settings-dialog.offsets-exposure-so-every")}
        </p>
      </div>
      <Button
        variant="outlined"
        size="small"
        className="shrink-0"
        onClick={handleMatchExposures}
        disabled={!source || targetIds.length === 0}
      >
        {t("presets.sync-settings-dialog.match")}
      </Button>
    </div>
  )
}
