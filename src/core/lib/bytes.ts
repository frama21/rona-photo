/** Big-endian byte helpers and CRC-32, the one copy shared by every container writer (JPEG segments, PNG chunks, EXIF). */

/**
 * Reads a big-endian 16-bit unsigned integer.
 * @param bytes - The buffer.
 * @param offset - Byte offset of the high byte.
 * @returns The value, 0-65535.
 */
export function u16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1]
}

/**
 * Writes a big-endian 16-bit unsigned integer.
 * @param bytes - The buffer.
 * @param offset - Byte offset of the high byte.
 * @param value - The value to write.
 */
export function writeU16(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >> 8) & 0xff
  bytes[offset + 1] = value & 0xff
}

/**
 * Writes a big-endian 32-bit unsigned integer.
 * @param bytes - The buffer.
 * @param offset - Byte offset of the highest byte.
 * @param value - The value to write.
 */
export function writeU32(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 24) & 0xff
  bytes[offset + 1] = (value >>> 16) & 0xff
  bytes[offset + 2] = (value >>> 8) & 0xff
  bytes[offset + 3] = value & 0xff
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

/**
 * CRC-32 (the PNG/zip polynomial) of a byte range.
 * @param bytes - The data.
 * @returns The unsigned checksum.
 */
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
