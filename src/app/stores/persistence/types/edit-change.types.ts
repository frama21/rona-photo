import type { AppStore } from "@/app/stores"
import type { HistoryState, ImageRecord } from "@/shared/entities/image-record"

/** The open project as the store holds it. */
export type Catalog = AppStore["catalog"]

/** A value before and after an edit. */
export interface Was<T = unknown> {
  was: T
  now: T
}

/** What a finished Develop edit leaves in a photo's record, with only the history steps that are new. */
export interface DevelopChange extends Pick<
  ImageRecord,
  "editSettings" | "masks" | "processed" | "editedAt" | "historyIndex"
> {
  /** Identifies the edit state before and after (see `editMark`). */
  mark: Was<string>
  /** The whole history by id, in order. */
  steps: string[]
  added: HistoryState[]
}

export interface PhotoChange {
  id: string
  /** Every other field that changed. */
  fields: Record<string, Was>
  develop?: DevelopChange
}

/** One finished edit of a project, as noted in the journal. */
export interface EditChange {
  photos: PhotoChange[]
  added: ImageRecord[]
  removed: { id: string; mark: string }[]
  /** Project parts that changed: name, collections, presets, … */
  parts: Record<string, Was>
}

/** What a journal adds to a database as read from disk. */
export interface Replay {
  /** Fields to set per photo. */
  photos: Map<string, Partial<ImageRecord>>
  added: ImageRecord[]
  removed: Set<string>
  parts: Record<string, unknown>
  /** Collections the journal knew: one it does not know came from elsewhere and stays. */
  collections: Set<string>
}

/** Every value a field had along the journal, as JSON, and the last one. */
export interface Trail {
  seen: Set<string | undefined>
  now: unknown
}
