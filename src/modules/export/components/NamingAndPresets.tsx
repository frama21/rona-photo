import { Save, Trash2 } from "lucide-react"
import { Button, Input, Label, Toggle } from "@/shared/components/ui"
import type { ExportForm } from "@/modules/export/types/use-export-form.types"
import { useT } from "@/shared/i18n"

export function NamingSection({
  template,
  preview,
  onChange
}: {
  template: string
  preview: string | null
  onChange: (template: string) => void
}) {
  const t = useT()

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="export-naming" className="text-xs">
        {t("export.naming-and-presets.file-naming")}
      </Label>
      <Input
        id="export-naming"
        value={template}
        onChange={e => onChange(e.target.value)}
        className="h-8 font-mono text-xs"
      />
      <p className="text-xs text-muted-foreground">
        {t("export.naming-and-presets.tokens")}{" "}
        <code className="rounded bg-surface-hover px-1">{"{OriginalName}"}</code>{" "}
        <code className="rounded bg-surface-hover px-1">{"{Sequence}"}</code>{" "}
        <code className="rounded bg-surface-hover px-1">{"{Date}"}</code>
      </p>
      {preview && (
        <p className="truncate text-xs text-muted-foreground">
          {t("export.naming-and-presets.preview")} <span className="font-mono text-foreground">{preview}</span>
        </p>
      )}
    </div>
  )
}

/** Preset chips (UI/UX §5.3): one press applies a saved export preset; the active one is pressed. */
export function PresetChips({
  form
}: {
  form: Pick<ExportForm, "exportPresets" | "presetId" | "applyPreset" | "savePreset" | "deletePreset">
}) {
  const t = useT()

  const { exportPresets, presetId, applyPreset, savePreset, deletePreset } = form
  return (
    <div
      role="group"
      aria-label={t("export.naming-and-presets.export-presets")}
      className="flex flex-wrap items-center gap-1.5"
    >
      {exportPresets.length === 0 && (
        <span className="text-xs text-muted-foreground">
          {t("export.naming-and-presets.no-presets-saved-yet")}
        </span>
      )}
      {exportPresets.map(p => (
        <Toggle
          key={p.id}
          variant="outline"
          size="sm"
          pressed={presetId === p.id}
          onPressedChange={on => on && applyPreset(p.id)}
          className="rounded-full"
        >
          {p.name}
        </Toggle>
      ))}
      <Button variant="ghost" size="sm" className="ml-auto text-xs" onClick={savePreset}>
        <Save aria-hidden="true" /> {t("export.naming-and-presets.save-as-preset")}
      </Button>
      {presetId && (
        <Button variant="ghost" size="sm" className="text-xs" onClick={deletePreset}>
          <Trash2 aria-hidden="true" /> {t("common.delete")}
        </Button>
      )}
    </div>
  )
}
