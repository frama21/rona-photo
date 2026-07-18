declare module "utif" {
  export interface IFD {
    /** Set by decodeImage() from the t256 tag; absent after a plain decode(). */
    width?: number
    /** Set by decodeImage() from the t257 tag; absent after a plain decode(). */
    height?: number
    data?: Uint8Array
    [tag: string]: unknown
  }
  export function decode(buffer: ArrayBuffer | Uint8Array): IFD[]
  export function decodeImage(buffer: ArrayBuffer | Uint8Array, ifd: IFD): void
  export function toRGBA8(ifd: IFD): Uint8Array
  export function encodeImage(
    rgba: Uint8Array | ArrayBuffer,
    width: number,
    height: number,
    metadata?: Record<string, unknown>
  ): ArrayBuffer
  /** Encodes just the TIFF header + IFDs (no pixel data); used by tiff16. */
  export function encode(ifds: IFD[]): ArrayBuffer
}
