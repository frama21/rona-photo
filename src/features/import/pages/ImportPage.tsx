/**
 * Import dialog (UID §14.2, PRD FR-CAT-002): drag & drop of files/folders,
 * file/folder pickers, duplicate skipping, and progress reporting. Composition only.
 */
import { ModalFrame } from "@/shared/components/ModalFrame"
import { DropZone } from "../components/DropZone"
import { ImportFooter } from "../components/ImportFooter"
import { ImportHeader } from "../components/ImportHeader"
import { ImportOptions } from "../components/ImportOptions"
import { ImportProgress } from "../components/ImportProgress"
import { NoProjectNotice } from "../components/NoProjectNotice"
import { StagedFiles } from "../components/StagedFiles"
import { setImportOpen } from "../helpers/close-import.helpers"

export function ImportDialog() {
  return (
    <ModalFrame id="import" className="max-w-xl" onOpenChange={setImportOpen}>
      <ImportHeader />
      <NoProjectNotice />
      <DropZone />
      <ImportOptions />
      <StagedFiles />
      <ImportProgress />
      <ImportFooter />
    </ModalFrame>
  )
}
