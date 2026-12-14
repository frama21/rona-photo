/** `${imageId}:${presetId}:${renderSignature}` → JPEG data URL; survives reopening the Presets tab. */
export const tileCache = new Map<string, string>()
