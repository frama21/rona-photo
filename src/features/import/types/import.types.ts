import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"

/** The Import dialog's shared state: the staged files and the options (kept across opens, like before). */
export interface ImportState {
  files: ScannedFile[]
  includeSubfolders: boolean
  readSidecars: boolean
  skipDuplicates: boolean
  dragOver: boolean
  importing: boolean
  /** Adds files, skipping ones already staged (same path and size). */
  addFiles: (next: ScannedFile[]) => void
  clearFiles: () => void
  setOption: (key: "includeSubfolders" | "readSidecars" | "skipDuplicates", on: boolean) => void
  setDragOver: (on: boolean) => void
  setImporting: (on: boolean) => void
}
