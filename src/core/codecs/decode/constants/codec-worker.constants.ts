/** Longest a codec job may run: a 48 MP JPEG XL on a phone is slow, a hung decoder must still end. */
export const CODEC_TIMEOUT_MS = 120_000
