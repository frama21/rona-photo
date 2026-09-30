export interface ScannedFile {
  file: File
  /** Path relative to the picked root, e.g. "2024/wedding/IMG_0001.CR3". */
  relativePath: string
  handle?: FileSystemFileHandle
  /** Sibling develop sidecars found next to the original, for import hydration. */
  sidecar?: { lumen?: File; xmp?: File }
}

/** The outcome of reading a project database from a folder. */
export type FolderJSONRead<T> =
  { status: "ok"; data: T; source: "main" | "bak" } | { status: "missing" } | { status: "corrupt" }
