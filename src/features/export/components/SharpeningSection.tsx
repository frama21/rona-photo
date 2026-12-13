import type { SharpenTarget } from "@/shared/entities/preset"
import { SHARPEN_LABELS } from "@/features/export/constants/export-form.constants"
import { translatedOptions } from "@/features/export/helpers/select-row.helpers"
import type { ExportForm } from "@/features/export/types/use-export-form.types"
import { FormSection } from "./FormSection"
import { SelectRow } from "./SelectRow"
import { useT } from "@/shared/i18n"

/**
 * Output sharpening for where the photo will be seen (None keeps the photo as edited).
 * @param props - `form`: the export form.
 * @returns The section.
 */
export function SharpeningSection({ form }: Readonly<{ form: Pick<ExportForm, "settings" | "update"> }>) {
  const t = useT()
  return (
    <FormSection title={t("export.section.sharpening")} hint={t("export.section.sharpening-hint")}>
      <SelectRow<SharpenTarget>
        id="export-sharpen"
        label={t("export.image-settings-column.sharpen-for")}
        value={form.settings.sharpenFor}
        options={translatedOptions(SHARPEN_LABELS, t)}
        onChange={v => form.update("sharpenFor", v)}
      />
    </FormSection>
  )
}
