/** Read-only view of another app's project database (E3-1; contract: design-system/foundations/ProjectDb.mdx). */
export type DbApp = "nata" | "rona" | "kala"
export type DbLabel = "red" | "yellow" | "green" | "blue" | "purple"

/** valid = readable; readonly = written by a newer version (a view is given when it is still readable); corrupt = unusable. */
export type DbStatus = "valid" | "readonly" | "corrupt"

export interface ViewFolder {
  id: string
  name: string
  /** KALA only. */
  parentId?: string
}

/** One media file. Optional fields are present only when the source app stores them and the value is not the default. */
export interface ViewFile {
  /** NATA: the file name (the `sortedPhotos` key). RONA and KALA: the path stored in the database, as is. */
  path: string
  /** A folder id from `folders`: sort folder (NATA) or bin folder (KALA). */
  folder?: string
  rating?: 1 | 2 | 3 | 4 | 5
  colorLabel?: DbLabel
  flag?: "pick" | "reject"
  keywords?: string[]
  /** RONA only: the original file was not found. */
  missing?: true
}

export interface ProjectDbView {
  app: DbApp
  /** The database format version as stored, e.g. "2.0", "2" (RONA `schemaVersion`), "5". */
  version: string
  name?: string
  folders: ViewFolder[]
  files: ViewFile[]
}

export interface ProjectDbResult {
  status: DbStatus
  view?: ProjectDbView
}

/** A parsed JSON object of unknown content. */
export type Obj = Record<string, unknown>
