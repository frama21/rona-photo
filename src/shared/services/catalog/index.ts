export {
  openProjectFromDirectory,
  createOpfsProject,
  deleteProjectById,
  getOriginalBlob,
  refreshRecentCount,
  writeSidecar
} from "./services/project.service"
// Opening a recent project also imports what its folder gained since.
export { getProjectDirHandle, getRecentProjects } from "./services/project-registry.service"
export { openProjectWithNewFiles as openProject } from "./services/open-project.service"
export {
  subscribeAmbiguities,
  getAmbiguities,
  decideLater,
  answerAmbiguity
} from "./services/catalog-ambiguity.service"
export { adoptCatalogAfterImport, catalogRoot, refreshCatalog, syncCatalog } from "./services/catalog-sync.service"
export { hasValidBackup } from "./services/catalog-file.service"
export { recoverFromBanner } from "./services/catalog-recovery.service"
export { rebuildMissingAssets } from "./services/rebuild-assets.service"
export { importFiles, toScannedFiles, attachSidecars } from "./services/import-images.service"
export { checkExternalChange, keepMine, reloadFromDisk } from "./services/external-change.service"
export { recordExportedFile } from "./services/export-source.service"
export { rejectedImageIds } from "./services/delete-images.service"

export { confirmDeleteFromDisk } from "./helpers/confirm-delete.helper"
export { undoLastBatch, undoLibraryAction, removeWithUndo, toastBatchWithUndo } from "./helpers/batch-undo.helper"
export type { ImportSummary } from "./types/import-images.types"
export { visibleImages } from "./helpers/filtering.helper"

export { useCatalogMarks } from "./hooks/use-catalog-marks.hook"
export { useThumbnail } from "./hooks/use-thumbnail.hook"
export * from "../processing"
export type { Ambiguity } from "./types/catalog-file.types"
export type { OpenFolderOutcome, ReconcileResult } from "./types/reconcile.types"
