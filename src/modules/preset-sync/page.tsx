/**
 * Selective Sync dialog (PRD FR-PRE-003): copies chosen panels of the active
 * image's edit settings onto the other selected photos.
 */
import { useEffect, useState } from "react"
import { useAppStore } from "@/app/stores"
import { PANEL_LABELS, type PanelKey } from "@/shared/entities/edit-settings"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useThumbnail } from "@/app/stores/catalog/services"
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Separator,
  Skeleton,
  toast
} from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

const ALL_PANELS = Object.keys(PANEL_LABELS) as PanelKey[]
const DEFAULT_UNCHECKED: ReadonlySet<PanelKey> = new Set(["crop", "retouch", "geometry"])

/**
 * The panels ticked by default (everything except crop, geometry and similar per-photo panels).
 * @returns The panels.
 */
function defaultChecked(): PanelKey[] {
  return ALL_PANELS.filter(p => !DEFAULT_UNCHECKED.has(p))
}

function SourceThumb({ image }: { image: ImageRecord }) {
  const url = useThumbnail(image, "sm")
  if (!url) return <Skeleton className="h-12 w-12 shrink-0 rounded" />
  return (
    <img
      src={url}
      alt={image.fileName}
      className="h-12 w-12 shrink-0 rounded border border-panel-border object-cover"
    />
  )
}

/** Opened with `openModal("preset-sync")` from the Develop filmstrip. */
export function SyncSettingsDialog() {
  const t = useT()
  const open = useAppStore(s => s.ui.presetSyncOpen)
  const onOpenChange = useAppStore(s => s.ui.setPresetSyncOpen)

  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const selectedImageIds = useAppStore(s => s.catalog.selectedImageIds)
  const images = useAppStore(s => s.catalog.images)

  const source = images.find(i => i.id === activeImageId) ?? null
  const targetIds = selectedImageIds.filter(id => id !== activeImageId)

  const [checked, setChecked] = useState<PanelKey[]>(defaultChecked)

  useEffect(() => {
    if (open) setChecked(defaultChecked())
  }, [open])

  /**
   * Ticks or unticks a panel.
   * @param panel - The panel.
   * @param on - Whether it is ticked.
   */
  const togglePanel = (panel: PanelKey, on: boolean) => {
    setChecked(prev => (on ? [...prev, panel] : prev.filter(p => p !== panel)))
  }

  /** Copies the ticked panels from the active photo to the other selected photos. */
  const handleApply = () => {
    if (!activeImageId || targetIds.length === 0 || checked.length === 0) return
    useAppStore.getState().catalog.syncSettings(activeImageId, targetIds, checked)
    toast({
      type: "success",
      title: t("presets.sync-settings-dialog.settings-synchronized"),
      description: t("presets.sync-settings-dialog.panels-applied", {
        panels: checked.length,
        photos: targetIds.length
      })
    })
    onOpenChange(false)
  }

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
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm">{t("presets.sync-settings-dialog.sync-settings")}</DialogTitle>
          <DialogDescription className="text-xs">
            {t("presets.sync-settings-dialog.copy-develop-settings-from")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3 rounded-md border border-panel-border bg-panel p-2">
          {source ? (
            <>
              <SourceThumb image={source} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-foreground">{source.fileName}</p>
                <p className="text-xs text-muted-foreground">{t("presets.sync-settings-dialog.source-photo")}</p>
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("presets.sync-settings-dialog.no-active-photo-selected")}
            </p>
          )}
          <span className="shrink-0 text-xs text-muted-foreground">
            → {t("presets.sync-settings-dialog.targets", { count: targetIds.length })}
          </span>
        </div>

        <Separator />

        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {ALL_PANELS.map(panel => (
            <div key={panel} className="flex items-center gap-2">
              <Checkbox
                id={`sync-panel-${panel}`}
                checked={checked.includes(panel)}
                onCheckedChange={v => togglePanel(panel, v === true)}
              />
              <Label htmlFor={`sync-panel-${panel}`} className="cursor-pointer text-xs">
                {PANEL_LABELS[panel]}
              </Label>
            </div>
          ))}
        </div>

        <Separator />

        {/* Match Total Exposures (PRD FR-PRE-003) — an exposure offset derived
            from each camera's metering, not a settings copy, so it stands
            apart from the panel checklist above. */}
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
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={handleMatchExposures}
            disabled={!source || targetIds.length === 0}
          >
            {t("presets.sync-settings-dialog.match")}
          </Button>
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            size="sm"
            onClick={handleApply}
            disabled={!source || targetIds.length === 0 || checked.length === 0}
          >
            {targetIds.length > 0
              ? t("presets.sync-settings-dialog.sync-count", { count: targetIds.length })
              : t("presets.sync-settings-dialog.sync")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
