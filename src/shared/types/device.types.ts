/** Rough device class for effort hints (UI/UX §5.3 "estimated effort note on slow devices"). */
export interface NavigatorHints {
  hardwareConcurrency?: number
  deviceMemory?: number
}

/** `navigator.connection` is not in lib.dom; only the one hint prefetching uses. */
export type ConnectionHints = { connection?: { saveData?: boolean } }
