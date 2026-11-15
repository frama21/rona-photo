/**
 * Export dialog (UID §14.3, PRD FR-EXP): format/quality/resize/watermark
 * options, naming templates, export presets, and batch progress.
 * Composition only: state lives in `useExportForm` (inside `ExportForm`), the sections are their own components.
 */
import { ModalFrame } from "@/shared/components/modal-frame"
import { ExportForm } from "./components/ExportForm"

export function ExportDialog() {
  return (
    <ModalFrame id="export" className="max-w-3xl scroll-pb-24">
      <ExportForm />
    </ModalFrame>
  )
}
