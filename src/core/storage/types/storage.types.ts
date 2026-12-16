export type AssetKind = "thumbnails" | "previews" | "originals" | "masks"

export type ThumbSize = "sm" | "md" | "lg" | "preview"

export interface ShardedDBMeta {
  images: string // IMAGES_SHARDED_MARKER
  imageChunks: number
  /** How many photos the shards hold together (absent in an index written before 2.14). */
  imageCount?: number
  /** SHA-256 of each shard file, in order (absent before 2.14, or where the browser has no Web Crypto). */
  imageChecksums?: string[]
}

/** The text files of one project on the active storage backend. */
export interface ShardFiles {
  read(name: string): Promise<string | null>
  write(name: string, text: string): Promise<void>
  remove(name: string): Promise<void>
}

export interface ShardRead {
  images: unknown[]
  /** Photos in shards no copy of which could be read. */
  missing: number
}

/** The outcome of saving a project database. */
export interface DBWrite {
  /** False when the previous version could not be kept as a backup (the save itself succeeded). */
  backedUp: boolean
}

/** One finished edit in the journal. */
export interface JournalEntry {
  key: string
  project: string
  /** The page load that made it. */
  tab: string
  seq: number
  at: string
  change: unknown
}

/** What is known of a project's shards on disk, so unchanged ones are skipped and good backups are never replaced. */
export interface ShardState {
  /** Checksum of each shard file as it is on disk. */
  onDisk: Map<string, string>
  /** The photos each of those files was written from. */
  written: Map<string, unknown[]>
  /** Checksums in the index on disk: the last complete save (empty for an index without them). */
  committed: string[]
  /** Shards whose last complete version already moved to `.bak` since that save. */
  rotated: Set<string>
}
