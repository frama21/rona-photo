import { Check, ChevronDown, Save, Trash2 } from "lucide-react"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/shared/components/ui"
import type { ExportForm } from "@/modules/export/types/use-export-form.types"
import { useT } from "@/shared/i18n"

/**
 * One compact "Preset: Custom ▾" menu: apply a saved export preset, save the current settings, delete the active one.
 * @param props - `form`: the export form.
 * @returns The menu.
 */
export function PresetMenu({
  form
}: Readonly<{
  form: Pick<ExportForm, "exportPresets" | "presetId" | "applyPreset" | "savePreset" | "deletePreset">
}>) {
  const t = useT()
  const { exportPresets, presetId, applyPreset, savePreset, deletePreset } = form
  const active = exportPresets.find(p => p.id === presetId)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outlined" size="regular" className="max-w-56 justify-between gap-1.5 text-xs">
            <span className="text-muted-foreground">{t("export.preset.label")}</span>
            <span className="truncate">{active?.name ?? t("export.preset.custom")}</span>
            <ChevronDown aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>{t("export.naming-and-presets.export-presets")}</DropdownMenuLabel>
        {exportPresets.length === 0 && (
          <DropdownMenuItem disabled>{t("export.naming-and-presets.no-presets-saved-yet")}</DropdownMenuItem>
        )}
        {exportPresets.map(p => (
          <DropdownMenuItem key={p.id} onSelect={() => applyPreset(p.id)}>
            <Check aria-hidden="true" className={p.id === presetId ? "opacity-100" : "opacity-0"} />
            {p.name}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={savePreset}>
          <Save aria-hidden="true" />
          {t("export.preset.save")}
        </DropdownMenuItem>
        {active && (
          <DropdownMenuItem onSelect={deletePreset}>
            <Trash2 aria-hidden="true" />
            {t("export.preset.delete", { name: active.name })}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
