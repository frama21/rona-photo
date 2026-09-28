import { useEffect, useRef } from "react"
import { pickExportFolder } from "../services/export.service"
import { useAppStore } from "@/app/stores"
import { DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { executeExport } from "../helpers/execute-export.helper"
import { useExportForm } from "../hooks/use-export-form.hook"
import { PresetMenu } from "./PresetMenu"
import { ExportMainView } from "./ExportMainView"
import { WatermarkEditorView } from "./WatermarkEditorView"
import { ExportFooter } from "./ExportFooter"
import { useT } from "@/shared/i18n"

/** The export dialog: header with the preset menu, the settings (or the watermark editor), and a footer kept in view. */
export function ExportForm() {
  const t = useT()

  const open = useAppStore(s => s.ui.exportDialogOpen)
  const setOpen = useAppStore(s => s.ui.setExportDialogOpen)
  const form = useExportForm(open)
  const { settings, records, destinationKind, exportFolder, setExportFolder, view } = form

  // Back from the watermark editor: focus returns to the "Edit" button that opened it (after the focus trap settles).
  const body = useRef<HTMLDivElement>(null)
  const lastView = useRef(view)
  useEffect(() => {
    const cameBack = lastView.current === "watermark" && view === "main"
    lastView.current = view
    if (!cameBack) return
    const id = setTimeout(() => body.current?.querySelector<HTMLElement>("[data-watermark-edit]")?.focus())
    return () => clearTimeout(id)
  }, [view])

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

  const subtitle =
    records.length === 1
      ? t("export.dialog.subtitle-one", { name: records[0].fileName })
      : t("common.photo-count", { count: records.length })

  return (
    <>
      <DialogHeader className="gap-3 pr-8">
        <div className="min-w-0">
          <DialogTitle className="text-sm">{t("common.export")}</DialogTitle>
          <DialogDescription className="truncate text-xs">{subtitle}</DialogDescription>
        </div>
        {view === "main" && (
          <div className="flex justify-center sm:justify-start">
            <PresetMenu form={form} />
          </div>
        )}
      </DialogHeader>

      <div ref={body} className="contents">
        {view === "main" ? <ExportMainView form={form} /> : <WatermarkEditorView form={form} />}
      </div>

      <ExportFooter form={form} onCancel={() => setOpen(false)} onExport={() => void handleExport()} />
    </>
  )
}
