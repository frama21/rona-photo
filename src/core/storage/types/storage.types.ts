export type AssetKind = "thumbnails" | "previews" | "originals" | "masks"

export type ThumbSize = "sm" | "md" | "lg" | "preview"

export interface ShardedDBMeta {
  images: string // IMAGES_SHARDED_MARKER
  imageChunks: number
}
