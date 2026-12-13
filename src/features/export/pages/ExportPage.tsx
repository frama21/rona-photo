/**
 * Export dialog (UID §14.3, PRD FR-EXP): format/quality/resize/watermark
 * options, naming templates, export presets, and batch progress.
 * Composition only: state lives in `useExportForm` (inside `ExportForm`), the sections are their own components.
 */
import { ModalFrame } from "@/shared/components/ModalFrame"
import { ExportForm } from "../components/ExportForm"

export function ExportDialog() {
  return (
    <ModalFrame id="export" className="max-w-3xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
      <ExportForm />
    </ModalFrame>
  )
}
