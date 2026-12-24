/** How urgent a decode is. A mutable reference, so a background decode can be promoted when someone starts waiting for it. */
export interface DecodePriority {
  /** 0 = someone is waiting for the result (opening a photo, an import); 1 = background (read-ahead, warm-up). */
  level: number
}

/** Options of a RAW decode that can be cancelled and ranked. */
export interface DecodeOptions {
  /** Aborted when the result is no longer needed: a queued decode is dropped, a running one is stopped. */
  signal?: AbortSignal
  /** Ranks the decode in the queue (foreground when omitted). */
  priority?: DecodePriority
  /** The catalog photo, so a RAW that fails is not decoded again this session. */
  photoId?: string
  /** A TIFF imported before its orientation and profile were applied: show it as it has looked since then. */
  asStored?: boolean
}

/** A decode waiting for its turn in the queue. */
export interface WaitingDecode {
  job: (abort: AbortSignal) => Promise<unknown>
  priority: DecodePriority
  signal?: AbortSignal
  seq: number
  resolve: (value: never) => void
  reject: (reason: unknown) => void
}
