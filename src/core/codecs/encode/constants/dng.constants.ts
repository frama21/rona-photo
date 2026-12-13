/**
 * Best-effort DNG encoder (Enhancement feature, FR-AI-004/005).
 *
 * A real Adobe DNG needs a full raw tag stack — color matrices, CFA layout,
 * per-channel calibration — that cannot be synthesised from an already
 * demosaiced RGB buffer. So this writes the pragmatic file the product settled
 * on: a valid, openable 16-bit RGB TIFF that ALSO carries DNG identity tags
 * (DNGVersion / DNGBackwardVersion / UniqueCameraModel) and is given a `.dng`
 * extension by the caller. It opens as an ordinary 16-bit image in most
 * viewers and announces itself as DNG 1.4; it is deliberately NOT a
 * camera-accurate raw and may not round-trip through raw-only pipelines.
 *
 * Input is top-down RGBA8 (canvas `getImageData` order). Each 8-bit sample is
 * promoted to 16-bit as `v << 8 | v` — filling the container without inventing
 * precision the AI op never produced. Big-endian ('MM'), uncompressed RGB.
 */

export const TYPE = { BYTE: 1, ASCII: 2, SHORT: 3, LONG: 4, RATIONAL: 5 } as const
