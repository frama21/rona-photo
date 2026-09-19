/**
 * Selective Sync dialog (PRD FR-PRE-003): copies chosen panels of the active
 * image's edit settings onto the other selected photos.
 */
import { useEffect, useState } from "react"
import { useAppStore } from "@shared/store"
import { PANEL_LABELS, type PanelKey } from "@engine/domain/edit-settings"
import type { ImageRecord } from "@engine/domain/image-record"
import { useThumbnail } from "@features/catalog"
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
} from "@shared/ui"

const ALL_PANELS = Object.keys(PANEL_LABELS) as PanelKey[]
const DEFAULT_UNCHECKED: ReadonlySet<PanelKey> = new Set(["crop", "retouch", "geometry"])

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

export interface SyncSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SyncSettingsDialog({ open, onOpenChange }: SyncSettingsDialogProps) {
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const selectedImageIds = useAppStore(s => s.catalog.selectedImageIds)
  const images = useAppStore(s => s.catalog.images)

  const source = images.find(i => i.id === activeImageId) ?? null
  const targetIds = selectedImageIds.filter(id => id !== activeImageId)

  const [checked, setChecked] = useState<PanelKey[]>(defaultChecked)

  useEffect(() => {
    if (open) setChecked(defaultChecked())
  }, [open])

  const togglePanel = (panel: PanelKey, on: boolean) => {
    setChecked(prev => (on ? [...prev, panel] : prev.filter(p => p !== panel)))
  }

  const handleApply = () => {
    if (!activeImageId || targetIds.length === 0 || checked.length === 0) return
    useAppStore.getState().catalog.syncSettings(activeImageId, targetIds, checked)
    toast({
      type: "success",
      title: "Settings synchronized",
      description: `${checked.length} panel${checked.length === 1 ? "" : "s"} applied to ${targetIds.length} photo${targetIds.length === 1 ? "" : "s"}.`
    })
    onOpenChange(false)
  }

  const handleMatchExposures = () => {
    if (!activeImageId || targetIds.length === 0) return
    const { matched, skipped } = useAppStore.getState().catalog.matchTotalExposures(activeImageId, targetIds)
    if (matched === 0) {
      toast({
        type: "warning",
        title: "Could not match exposures",
        description: "Matching reads shutter, aperture and ISO from EXIF, and these photos have none."
      })
      return
    }
    toast({
      type: "success",
      title: `Exposure matched on ${matched} photo${matched === 1 ? "" : "s"}`,
      description: skipped > 0 ? `${skipped} skipped — no shutter/aperture/ISO in EXIF.` : undefined
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm">Sync Settings</DialogTitle>
          <DialogDescription className="text-xs">
            Copy develop settings from the active photo to the other selected photos.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3 rounded-md border border-panel-border bg-panel p-2">
          {source ? (
            <>
              <SourceThumb image={source} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-foreground">{source.fileName}</p>
                <p className="text-xs text-muted-foreground">Source photo</p>
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">No active photo selected.</p>
          )}
          <span className="shrink-0 text-xs text-muted-foreground">
            → {targetIds.length} selected photo{targetIds.length === 1 ? "" : "s"}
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
            <p className="text-xs font-medium text-foreground">Match Total Exposures</p>
            <p className="text-xs text-muted-foreground">
              Offsets Exposure so every photo matches the source&rsquo;s brightness, using the shutter, aperture
              and ISO each was shot at.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={handleMatchExposures}
            disabled={!source || targetIds.length === 0}
          >
            Match
          </Button>
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleApply}
            disabled={!source || targetIds.length === 0 || checked.length === 0}
          >
            Sync {targetIds.length > 0 ? `${targetIds.length} Photo${targetIds.length === 1 ? "" : "s"}` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
