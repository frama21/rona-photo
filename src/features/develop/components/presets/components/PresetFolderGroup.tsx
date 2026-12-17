/** One folder of the Presets list and its rows: apply, hover-preview and delete a preset. */
import * as React from "react"
import { Trash2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { Preset } from "@/core/entities/preset"
import { confirmDialog, ListGroup, ListRow, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores"
import { PreviewHoverContext } from "../constants"
import type { PresetRowProps } from "../types"

function PresetRow({ preset, deletable }: Readonly<PresetRowProps>): React.JSX.Element {
  const t = useT()

  const applyPreset = useEditorStore(s => s.applyPresetToCurrent)
  const deletePreset = useAppStore(s => s.catalog.deletePreset)
  const onHover = React.useContext(PreviewHoverContext)

  return (
    <ListRow
      label={preset.name}
      title={preset.name}
      onSelect={() => applyPreset(preset.id)}
      onHover={on => onHover(on ? preset : null)}
      actions={
        deletable
          ? [
              {
                label: t("presets.presets-panel.delete-preset", { name: preset.name }),
                icon: <Trash2 aria-hidden="true" />,
                danger: true,
                onClick: () => {
                  void confirmDialog({
                    title: t("presets.presets-panel.confirm-delete", { name: preset.name }),
                    destructive: true
                  }).then(ok => {
                    if (!ok) return
                    deletePreset(preset.id)
                    toast({
                      type: "info",
                      title: t("presets.presets-panel.preset-deleted", { name: preset.name })
                    })
                  })
                }
              }
            ]
          : undefined
      }
    />
  )
}

export function PresetFolderGroup({
  folder,
  presets,
  deletable
}: Readonly<{
  folder: string
  presets: Preset[]
  deletable: boolean
}>): React.JSX.Element {
  return (
    <ListGroup title={folder}>
      {presets.map(preset => (
        <PresetRow key={preset.id} preset={preset} deletable={deletable} />
      ))}
    </ListGroup>
  )
}
