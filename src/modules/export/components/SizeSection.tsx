import type { ResizeMode } from "@/shared/entities/preset"
import { Input } from "@/shared/components/ui"
import { RESIZE_LABELS } from "@/modules/export/constants/export-form.constant"
import { translatedOptions } from "@/modules/export/helpers/select-row.helper"
import type { ExportForm } from "@/modules/export/types/use-export-form.types"
import { FormSection } from "./FormSection"
import { SelectRow } from "./SelectRow"
import { useT } from "@/shared/i18n"

/**
 * Size: keep the original or resize, with the resulting pixel size of the first photo spelled out.
 * @param props - `form`: the export form.
 * @returns The section.
 */
export function SizeSection({ form }: Readonly<{ form: Pick<ExportForm, "settings" | "update" | "outputSize"> }>) {
  const t = useT()
  const { settings, update, outputSize } = form
  const isMp = settings.resizeMode === "megapixels"
  const shown = isMp ? settings.resizeValue / 100 : settings.resizeValue

  return (
    <FormSection title={t("common.size")} hint={t("export.section.size-hint")}>
      <SelectRow<ResizeMode>
        id="export-resize"
        label={t("export.image-settings-column.resize")}
        value={settings.resizeMode}
        options={translatedOptions(RESIZE_LABELS, t)}
        onChange={v => update("resizeMode", v)}
        triggerClass="w-40"
      />
      {settings.resizeMode !== "original" && (
        <div className="flex items-center justify-end gap-2">
          <Input
            size="regular"
            id="export-resize-value"
            name="export-resize-value"
            type="number"
            aria-label={
              isMp ? t("export.image-settings-column.target-mp") : t("export.image-settings-column.target-px")
            }
            min={isMp ? 0.1 : 16}
            step={isMp ? 0.1 : 1}
            value={shown}
            onChange={e => {
              const n = Number(e.target.value)
              if (!Number.isFinite(n)) return
              update("resizeValue", isMp ? Math.round(n * 100) : Math.round(n))
            }}
            className="w-24 text-xs"
          />
          <span className="text-xs text-muted-foreground">
            {isMp ? t("export.image-settings-column.unit-mp") : t("export.image-settings-column.unit-px")}
          </span>
        </div>
      )}
      {outputSize && (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {t("export.size.output", { width: outputSize.width, height: outputSize.height })}
        </p>
      )}
    </FormSection>
  )
}
