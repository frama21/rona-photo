import { IMPORTABLE_EXTENSIONS } from "@/core/codecs/decode/constants"

/** Photo, sidecar and app file extensions whose file names are redacted. */
export const REDACTED_EXTENSIONS = [...IMPORTABLE_EXTENSIONS, "xmp", "json", "onnx", "wasm", "rona"]
