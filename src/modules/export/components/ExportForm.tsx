import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { ensureDestinationAccess } from "../services/export-access.service"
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

  // Back from the watermark editor: focus returns to the "Edit" button that opened it (in a layout effect, before the dialog's focus trap sees focus fall to the body).
  const body = useRef<HTMLDivElement>(null)
  const lastView = useRef(view)
  useLayoutEffect(() => {
    const cameBack = lastView.current === "watermark" && view === "main"
    lastView.current = view
    if (cameBack) body.current?.querySelector<HTMLElement>("[data-watermark-edit]")?.focus()
  }, [view])

  // Opening the dialog puts focus on its title, not on the Preset button: a mouse open then shows no focus ring there.
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (open) title.current?.focus({ preventScroll: true })
  }, [open])

  // True while the folder permission/picker is open: a second click must not open another picker or start a second job.
  const [starting, setStarting] = useState(false)

  /** Starts the export (asking for a folder first if needed) and closes the dialog. */
  const handleExport = async () => {
    if (records.length === 0 || starting) return
    setStarting(true)
    try {
      await startExport()
    } finally {
      setStarting(false)
    }
  }

  /** Asks for the destination, then runs the export in the background. */
  const startExport = async () => {
    // Ask for write access from this click (a user gesture): a remembered folder whose permission lapsed is asked
    // again, and the picker opens when there is none or it was refused — one prompt for the whole batch. The dialog
    // stays open when the user cancels.
    const access = await ensureDestinationAccess(destinationKind, exportFolder)
    if (access === false) return
    const folder = access ?? exportFolder
    if (destinationKind === "folder" && folder !== exportFolder) setExportFolder(folder)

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
      <DialogHeader className="gap-3">
        <div className="min-w-0 space-y-1.5">
          <DialogTitle ref={title} tabIndex={-1} className="outline-none">
            {t("common.export")}
          </DialogTitle>
          <DialogDescription className="truncate">{subtitle}</DialogDescription>
        </div>
        {view === "main" && (
          <div className="flex justify-start">
            <PresetMenu form={form} />
          </div>
        )}
      </DialogHeader>

      {/* Only the settings scroll: the header above and the footer below stay put. A minimum height keeps the dialog the same size in both views. */}
      <div
        ref={body}
        className="-mx-6 min-h-[min(26rem,50dvh)] overflow-y-auto px-6 py-2 [scrollbar-gutter:stable]"
      >
        {view === "main" ? <ExportMainView form={form} /> : <WatermarkEditorView form={form} />}
      </div>

      <ExportFooter
        form={form}
        starting={starting}
        onCancel={() => setOpen(false)}
        onExport={() => void handleExport()}
      />
    </>
  )
}
