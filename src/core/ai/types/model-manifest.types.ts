export interface ModelEntry {
  file: string
  version: number
  size: number
  sha256: string
  purpose: string
  licence: string
  attribution: string
  credit?: string
  source: string
}

/** One cached copy of a model, and whether it is the one under the current key. */
export interface CachedCopy {
  cache: Cache
  request: Request
  current: boolean
}
