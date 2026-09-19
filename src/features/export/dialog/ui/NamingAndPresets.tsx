import { Save, Trash2 } from "lucide-react"
import { Button, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@shared/ui"
import type { ExportForm } from "../lib/use-export-form"

export function NamingSection({
  template,
  preview,
  onChange
}: {
  template: string
  preview: string | null
  onChange: (template: string) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="export-naming" className="text-xs">
        File Naming
      </Label>
      <Input
        id="export-naming"
        value={template}
        onChange={e => onChange(e.target.value)}
        className="h-8 font-mono text-xs"
      />
      <p className="text-xs text-muted-foreground">
        Tokens: <code className="rounded bg-surface-hover px-1">{"{OriginalName}"}</code>{" "}
        <code className="rounded bg-surface-hover px-1">{"{Sequence}"}</code>{" "}
        <code className="rounded bg-surface-hover px-1">{"{Date}"}</code>
      </p>
      {preview && (
        <p className="truncate text-xs text-muted-foreground">
          Preview: <span className="font-mono text-foreground">{preview}</span>
        </p>
      )}
    </div>
  )
}

export function PresetSection({
  form
}: {
  form: Pick<ExportForm, "exportPresets" | "presetId" | "applyPreset" | "savePreset" | "deletePreset">
}) {
  const { exportPresets, presetId, applyPreset, savePreset, deletePreset } = form
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="export-preset" className="text-xs">
        Export Preset
      </Label>
      <div className="flex items-center gap-2">
        <Select value={presetId || undefined} onValueChange={applyPreset}>
          <SelectTrigger id="export-preset" className="h-8 flex-1 text-xs">
            <SelectValue placeholder={exportPresets.length === 0 ? "No presets saved" : "Choose preset…"} />
          </SelectTrigger>
          <SelectContent>
            {exportPresets.map(p => (
              <SelectItem key={p.id} value={p.id} className="text-xs">
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" aria-label="Save current settings as preset" onClick={savePreset}>
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Delete selected preset"
          onClick={deletePreset}
          disabled={!presetId}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
