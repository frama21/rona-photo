export {
  createProjectFromDirectory,
  createOpfsProject,
  openProject,
  deleteProjectById,
  getRecentProjects,
  getOriginalBlob,
  getProjectDirHandle,
  writeSidecar
} from "./api/project-service"
export { importFiles, toScannedFiles, attachSidecars } from "./api/import-images"
export { rejectedImageIds } from "./api/delete-images"

export { confirmDeleteFromDisk } from "./lib/confirm-delete"
export type { ImportSummary } from "./api/import-images"
export { visibleImages } from "./lib/filtering"

export { useThumbnail } from "./lib/use-thumbnail"
export { buildKeywordTree, collectKeywordSuggestions, splitKeywordPath } from "./lib/keyword-tree"
export type { KeywordNode } from "./lib/keyword-tree"
export * from "./processing"
