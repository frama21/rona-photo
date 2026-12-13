import { useEffect } from "react"
import { useAppStore } from "@/app/stores"
import { PANEL_LABELS } from "@/shared/entities/edit-settings"
import { Checkbox, Label } from "@/shared/components/ui"
import { ALL_PANELS } from "../constants/preset-sync.constants"
import { usePresetSyncStore } from "../stores/preset-sync.store"

/** One checkbox per panel; each opening starts from the default ticks. */
export function PanelChecklist() {
  const open = useAppStore(s => s.ui.presetSyncOpen)
  const checked = usePresetSyncStore(s => s.checked)
  const togglePanel = usePresetSyncStore(s => s.togglePanel)

  useEffect(() => {
    if (open) usePresetSyncStore.getState().reset()
  }, [open])

  return (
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
  )
}
