/**
 * Import dialog (UID §14.2, PRD FR-CAT-002): drag & drop of files/folders,
 * file/folder pickers, duplicate skipping, and progress reporting. Composition only.
 */
import { ModalFrame } from "@/shared/components/ModalFrame"
import {
  DropZone,
  ImportFooter,
  ImportHeader,
  ImportOptions,
  ImportProgress,
  NoProjectNotice,
  StagedFiles
} from "../components"
import { setImportOpen } from "../helpers"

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
