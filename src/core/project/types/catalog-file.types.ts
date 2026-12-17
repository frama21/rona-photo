import type { Catalog, CatalogStatus } from "@/core/entities/catalog"
import type { ImageRecord } from "@/core/entities/image-record"
import type { Collection } from "@/core/entities/project-db"

/** The facts a new catalog entry needs from the file on disk. */
export interface FileInfo {
  size: number
  mtime: number
  fp: string
}

/** What reading the catalog found: no file yet, or its status and (unless corrupt) its content. */
export type CatalogRead =
  { status: "none"; catalog: null; text: null } | { status: CatalogStatus; catalog: Catalog | null; text: string }

/** Why a write did not happen, or that it did. `unchanged`: nothing to write. */
export type CatalogWrite = "written" | "unchanged" | "readonly" | "corrupt"

/** A file on disk that an entry with several candidates may have moved to. */
interface CatalogCandidate {
  path: string
  size: number
  modified: number
}

/** An entry whose file has more than one candidate: the user is asked which one it is. */
export interface Ambiguity {
  id: string
  path: string
  candidates: CatalogCandidate[]
}

/** What mirroring RONA's data into the catalog works from. */
export interface MirrorInput {
  /** The project's photos. */
  images: ImageRecord[]
  /** The project's collections. */
  collections: Collection[]
  /** Whether a photo's data changed since the last sync, by id. */
  changed: (id: string) => boolean
  /** Fingerprint data for photos that need a new entry, by relative path. */
  info: ReadonlyMap<string, FileInfo>
  /** Names a new entry. */
  newId: () => string
  /** Ids of collections RONA has seen in the catalog (only those can be deleted by RONA). */
  known: ReadonlySet<string>
  /** Each collection as it was at the last sync. */
  base?: ReadonlyMap<string, CollectionBase>
  /** Collection ids to leave alone this time (RONA's copy is older than the project's). */
  keep?: ReadonlySet<string>
}

/** What the catalog changes in the project before a sync: photos and collections to patch, add, or remove. */
export interface Adoption {
  images: Map<string, Partial<Pick<ImageRecord, "rating" | "colorLabel" | "flag" | "keywords" | "source">>>
  collections: Map<string, Collection>
  added: Collection[]
  /** Collections synced before that another app deleted from the catalog since. */
  removed: string[]
}

/** A collection as it was at the last sync (name and members): the base of a three-way merge with the catalog. */
export interface CollectionBase {
  name: string
  imageIds: string[]
}

/**
 * Sync state of one project. A project that was just left may still be saving, so each keeps its own.
 */
export interface SyncState {
  /** The project's id ("" when the caller gave none). */
  id: string
  /** Its folder. */
  root: FileSystemDirectoryHandle
  /** Browser storage keeps the originals in a folder of their own. */
  opfs: boolean
  /** The last synced signature per photo. */
  last: Map<string, string>
  /** The collection ids seen in the catalog. */
  known: Set<string>
  /** Each collection as it was at the last sync: the base of the three-way merge. */
  base: Map<string, CollectionBase>
  /** The revision of the catalog as last seen here: a newer one written by another app is a change to report. */
  seen: number
}

/** Who writes the catalog, and how it names a new entry. */
export interface CatalogIdentity {
  writer: Catalog["writer"]
  newId: () => string
}

/** What the catalog sync needs from whoever holds the open project. */
export interface CatalogHost extends CatalogIdentity {
  /** The open project now. */
  current: () => {
    projectId: string | null
    projectMode: string
    images: ImageRecord[]
    collections: Collection[]
    catalogStatus: "none" | CatalogStatus
    readOnly?: boolean
  }
  setStatus: (status: CatalogStatus) => void
  /** Applies what the catalog changes in the open project. */
  adopt: (adoption: Adoption) => void
  /** Notes that these collections are in the catalog now. */
  markSynced: (ids: ReadonlySet<string>) => void
}
