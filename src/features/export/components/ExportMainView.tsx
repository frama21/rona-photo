import { Separator } from "@/shared/components/ui"
import { buildFileName } from "@/features/export/services/export.service"
import type { ExportForm } from "@/features/export/types/use-export-form.types"
import { FileSection } from "./FileSection"
import { SizeSection } from "./SizeSection"
import { SharpeningSection } from "./SharpeningSection"
import { MetadataSection } from "./MetadataSection"
import { WatermarkRow } from "./WatermarkRow"
import { DestinationSection } from "./DestinationSection"
import { FileNameSection } from "./FileNameSection"

/**
 * The export settings, grouped: what the file is (left on desktop) and where it goes (right). One column on phones.
 * @param props - `form`: the export form.
 * @returns The view.
 */
export function ExportMainView({ form }: Readonly<{ form: ExportForm }>) {
  const { settings, records, update } = form
  const preview =
    records.length > 0 ? buildFileName(settings.namingTemplate, records[0], 1, settings.format) : null
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">
        <FileSection form={form} />
        <Separator />
        <SizeSection form={form} />
        <Separator />
        <SharpeningSection form={form} />
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <MetadataSection form={form} />
        <Separator />
        <WatermarkRow form={form} />
        <Separator />
        <DestinationSection form={form} />
        <Separator />
        <FileNameSection
          template={settings.namingTemplate}
          preview={preview}
          onChange={v => update("namingTemplate", v)}
        />
      </div>
    </div>
  )
}
