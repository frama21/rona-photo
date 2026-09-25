export interface DeleteFromDiskResult {
  deleted: number
  /** Files the browser would not remove — their records stay in the catalog. */
  failed: Array<{ fileName: string; reason: string }>
}
