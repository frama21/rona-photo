export interface Entry {
  tag: number
  type: number
  count: number
  /** 4-byte, already big-endian value/offset field; filled for inline entries. */
  inline?: [number, number, number, number]
  /** Big-endian payload placed in the external region; offset patched into `inline`. */
  external?: Uint8Array
}
