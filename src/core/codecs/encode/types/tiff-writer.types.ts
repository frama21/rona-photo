/** One IFD entry: tag, TIFF field type (2 ASCII, 3 SHORT, 4 LONG, 5 RATIONAL, 7 UNDEFINED) and values. */
export interface TiffEntry {
  tag: number
  type: 2 | 3 | 4 | 5 | 7
  /** Numbers for SHORT/LONG, [numerator, denominator] pairs flattened for RATIONAL, bytes for ASCII/UNDEFINED. */
  values: number[] | Uint8Array
}
