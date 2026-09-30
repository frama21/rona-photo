/** How hard an import may work on this device. */
export interface ImportProfile {
  /** Photos processed at once. LibRaw itself stays one at a time; this overlaps decode with encode and writes. */
  concurrency: number
  /** Whether RAW previews may be warmed in the background after an import (memory and battery permitting). */
  warmUp: boolean
}
