// Untrusted-TIFF guards. A crafted .tif/.tiff is decoded on the main thread
// (import has no worker), so a malformed one must fail fast, never hang or OOM:
//  - MAX_TIFF_IFDS bounds the IFD chain (see validateTiffChain).
//  - MAX_TIFF_MEGAPIXELS caps the pixel budget of the page we actually decode,
//    since UTIF allocates ~w·h·4 bytes straight from the file's declared dims.
export const MAX_TIFF_IFDS = 64

export const MAX_TIFF_MEGAPIXELS = 512
