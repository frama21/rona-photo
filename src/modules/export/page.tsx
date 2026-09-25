/**
 * Export dialog (UID §14.3, PRD FR-EXP): format/quality/resize/watermark
 * options, naming templates, export presets, and batch progress.
 * Composition only: state lives in `useExportForm`, the sections are their own components.
 */
import { describeExport } from "./helpers/export-summary.helper"
import { buildFileName, pickExportFolder } from "./services/export.service"
import { useAppStore } from "@/app/stores"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Separator
} from "@/shared/components/ui"
import { executeExport } from "./helpers/execute-export.helper"
import { useExportForm } from "./hooks/use-export-form.hook"
import { DestinationSection } from "./components/DestinationSection"
import { ImageSettingsColumn } from "./components/ImageSettingsColumn"
import { NamingSection, PresetChips } from "./components/NamingAndPresets"
import { useT } from "@/shared/i18n"

export function ExportDialog() {
  const t = useT()

  const open = useAppStore(s => s.ui.exportDialogOpen)
  const setOpen = useAppStore(s => s.ui.setExportDialogOpen)
  const form = useExportForm(open)
  const { settings, records, destinationKind, exportFolder, setExportFolder } = form

  /** Starts the export (asking for a folder first if needed) and closes the dialog. */
  const handleExport = async () => {
    if (records.length === 0) return

    // Folder mode with nothing picked yet: open the picker from this click
    // (a user gesture) instead of failing — one dialog for the whole batch.
    let folder = exportFolder
    if (destinationKind === "folder" && !folder) {
      folder = await pickExportFolder()
      if (!folder) return // user cancelled
      setExportFolder(folder)
    }

    // Close immediately and run in the background — progress + a ✕ to cancel
    // live in the status bar, so the user can keep editing while it renders.
    const destination = { kind: destinationKind, directory: folder }
    setOpen(false)
    void executeExport(records, settings, destination)
  }

  const namePreview =
    records.length > 0 ? buildFileName(settings.namingTemplate, records[0], 1, settings.format) : null

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-sm">{t("common.export")}</DialogTitle>
          <DialogDescription className="text-xs">
            {t("export.export-dialog.description", { count: records.length })}
          </DialogDescription>
        </DialogHeader>

        <PresetChips form={form} />

        <div className="grid gap-6 md:grid-cols-2">
          <ImageSettingsColumn form={form} />

          {/* RIGHT column — destination, naming, presets, summary */}
          <div className="flex flex-col gap-3">
            <DestinationSection form={form} />
            <Separator />
            <NamingSection
              template={settings.namingTemplate}
              preview={namePreview}
              onChange={v => form.update("namingTemplate", v)}
            />
            <Separator />
            <p aria-live="polite" className="text-xs font-medium text-foreground">
              {describeExport(settings, records.length, t)}
            </p>
            <p className="text-xs text-muted-foreground">{t("export.export-dialog.progress-and-cancel-appear")}</p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button size="sm" onClick={handleExport} disabled={records.length === 0}>
            {t("common.export")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
