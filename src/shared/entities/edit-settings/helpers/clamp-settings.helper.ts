/**
 * The range half of the trust boundary for untrusted settings (presets, `.lumen.json` and `.xmp` sidecars, project DBs):
 * `hydrateEditSettings` / `applyPartialSettings` already keep every number finite; this keeps each one inside the range
 * its slider allows, so a hostile or foreign file cannot push a shader uniform out of the domain the render pass was
 * built for (SRS-FTR-002). Values already in range are untouched, so it is idempotent and free for honest data.
 */
import type { EditSettings } from "../types/edit-settings.types"

type Range = readonly [min: number, max: number]

const PCT: Range = [0, 100]
const SIGNED: Range = [-100, 100]

/** Ranges by dotted path (from the documented ranges in `types.ts` and the panels' slider metadata). */
const RANGES: Record<string, Range> = {
  exposure: [-5, 5],
  contrast: SIGNED,
  highlights: SIGNED,
  shadows: SIGNED,
  whites: SIGNED,
  blacks: SIGNED,
  temp: [2000, 50000],
  tint: [-150, 150],
  vibrance: SIGNED,
  saturation: SIGNED,
  clarity: SIGNED,
  dehaze: SIGNED,
  "colorGrading.blending": PCT,
  "colorGrading.balance": SIGNED,
  "vignette.amount": SIGNED,
  "vignette.midpoint": PCT,
  "vignette.feather": PCT,
  "vignette.roundness": SIGNED,
  "grain.amount": PCT,
  "grain.size": PCT,
  "grain.roughness": PCT,
  "sharpening.amount": [0, 150],
  "sharpening.radius": [0.5, 3],
  "sharpening.detail": PCT,
  "sharpening.masking": PCT,
  "noiseReduction.luminance": PCT,
  "noiseReduction.luminanceDetail": PCT,
  "noiseReduction.luminanceContrast": PCT,
  "noiseReduction.color": PCT,
  "noiseReduction.colorDetail": PCT,
  "lensProfile.distortion": SIGNED,
  "lensProfile.caRed": SIGNED,
  "lensProfile.caBlue": SIGNED,
  "lensProfile.vignetteAmount": SIGNED,
  "lensProfile.vignetteMidpoint": PCT,
  "defringe.amount": PCT,
  "geometry.vertical": SIGNED,
  "geometry.horizontal": SIGNED,
  "geometry.rotate": [-45, 45],
  "geometry.aspect": SIGNED,
  "geometry.scale": [50, 150],
  "geometry.xOffset": SIGNED,
  "geometry.yOffset": SIGNED,
  "crop.angle": [-45, 45],
  "lut.intensity": PCT
}

/**
 * Clamps a value into a [low, high] range.
 * @param v - The value.
 * @returns The clamped value.
 */
const clamp = (v: number, [lo, hi]: Range) => Math.min(hi, Math.max(lo, v))

/**
 * Applies `fn` to the number at a dotted path if there is one.
 * @param root - The settings object.
 * @param path - Dot-separated path to the number.
 * @param fn - Maps the old number to the new one.
 */
function at(root: Record<string, unknown>, path: string, fn: (v: number) => number): void {
  const keys = path.split(".")
  let node: unknown = root
  for (const k of keys.slice(0, -1)) {
    if (!node || typeof node !== "object") return
    node = (node as Record<string, unknown>)[k]
  }
  const leaf = keys[keys.length - 1]
  if (node && typeof node === "object" && typeof (node as Record<string, unknown>)[leaf] === "number")
    (node as Record<string, number>)[leaf] = fn((node as Record<string, number>)[leaf])
}

/**
 * Clamps `settings` in place and returns it.
 * @param settings - The settings to clamp (mutated).
 * @returns The same object, every slider inside its range.
 */
export function clampEditSettings(settings: EditSettings): EditSettings {
  const root = settings as unknown as Record<string, unknown>
  for (const [path, range] of Object.entries(RANGES)) at(root, path, v => clamp(v, range))
  for (const wheel of ["shadows", "midtones", "highlights"] as const) {
    at(root, `colorGrading.${wheel}.hue`, v => clamp(v, [0, 360]))
    at(root, `colorGrading.${wheel}.sat`, v => clamp(v, PCT))
    at(root, `colorGrading.${wheel}.lum`, v => clamp(v, SIGNED))
  }
  const hsl = settings.hsl as unknown as Record<string, Record<string, number>> | undefined
  if (hsl)
    for (const range of Object.keys(hsl))
      for (const channel of ["hue", "sat", "lum"])
        at(hsl as Record<string, unknown>, `${range}.${channel}`, v => clamp(v, SIGNED))
  const rect = settings.crop?.rect
  if (rect) {
    rect.width = clamp(rect.width, [0.02, 1])
    rect.height = clamp(rect.height, [0.02, 1])
    rect.x = clamp(rect.x, [0, 1 - rect.width])
    rect.y = clamp(rect.y, [0, 1 - rect.height])
  }
  return settings
}
