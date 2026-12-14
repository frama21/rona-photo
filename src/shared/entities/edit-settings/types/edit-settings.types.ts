/** Non-destructive edit parameters (TDD §5.4, PRD §4.4). */

export type ColorRange = "red" | "orange" | "yellow" | "green" | "aqua" | "blue" | "purple" | "magenta"

interface HSLAdjustment {
  hue: number // -100..100
  sat: number // -100..100
  lum: number // -100..100
}

export interface ToneWheel {
  hue: number // 0..360
  sat: number // 0..100
  lum: number // -100..100
}

/** One tone-curve control point: input and output, both 0..1. */
export type CurvePoint = [x: number, y: number]

/** A point-curve channel of the tone curve. */
export type CurveChannel = "rgb" | "red" | "green" | "blue"

/** The tone curve (ADR-0052): a parametric curve, then the RGB point curve, then one point curve per channel. */
export interface ToneCurve {
  /** Point curves, sorted by x, at least 2 points; `[[0,0],[1,1]]` is a straight line. */
  rgb: CurvePoint[]
  red: CurvePoint[]
  green: CurvePoint[]
  blue: CurvePoint[]
  /** Parametric regions, -100..100. */
  shadows: number
  darks: number
  lights: number
  highlights: number
  /** Region boundaries, 0..100 and in this order (25 / 50 / 75 by default). */
  shadowSplit: number
  midtoneSplit: number
  highlightSplit: number
}

export interface RetouchSpot {
  id: string
  /** `redeye` neutralises red pupils inside the circle; it ignores src. */
  mode: "clone" | "heal" | "redeye"
  /** Normalized [0,1] coordinates relative to image dimensions. */
  srcX: number
  srcY: number
  dstX: number
  dstY: number
  /** Radius normalized to image width. */
  radius: number
  feather: number // 0..100
  opacity: number // 0..100
}

export type CropAspect =
  "original" | "free" | "1:1" | "4:5" | "5:4" | "2:3" | "3:2" | "16:9" | "9:16" | "21:9" | "1:2.39" | "custom"

/** Composition overlays offered by the crop tool (PRD §4.4.7). */
export type CropGuide = "thirds" | "golden" | "diagonal" | "triangle" | "grid" | "center"

export interface EditSettings {
  // Light
  exposure: number // -5.00..+5.00 EV
  contrast: number // -100..+100
  highlights: number // -100..+100
  shadows: number // -100..+100
  whites: number // -100..+100
  blacks: number // -100..+100
  toneCurve: ToneCurve

  // Color
  temp: number // 2000..50000 K
  tint: number // -150..+150
  vibrance: number // -100..+100
  saturation: number // -100..+100

  // Color Grading (3-way wheels)
  colorGrading: {
    shadows: ToneWheel
    midtones: ToneWheel
    highlights: ToneWheel
    /** The whole image, at full weight: not shaped by Blending or Balance (Lightroom's Global). Added in 2.12. */
    global: ToneWheel
    blending: number // 0..100
    balance: number // -100..+100
  }

  // HSL / Color Mixer (per-range) + B&W
  hsl: Record<ColorRange, HSLAdjustment>
  monochrome: boolean

  // Effects
  clarity: number // -100..+100
  dehaze: number // -100..+100
  vignette: {
    amount: number // -100..+100
    midpoint: number // 0..100
    feather: number // 0..100
    roundness: number // -100..+100
  }
  grain: {
    amount: number // 0..100
    size: number // 0..100
    roughness: number // 0..100
  }

  // Detail
  sharpening: {
    amount: number // 0..150
    radius: number // 0.5..3.0
    detail: number // 0..100
    masking: number // 0..100
  }
  noiseReduction: {
    luminance: number // 0..100
    luminanceDetail: number // 0..100
    luminanceContrast: number // 0..100
    color: number // 0..100
    colorDetail: number // 0..100
  }

  // Optics
  lensProfile: {
    enabled: boolean
    make: string
    model: string
    distortion: number // -100..+100 (manual)
    caRed: number // -100..+100
    caBlue: number // -100..+100
    vignetteAmount: number // -100..+100 (lens falloff correction)
    vignetteMidpoint: number // 0..100 (where the correction starts)
  }
  defringe: {
    enabled: boolean
    amount: number // 0..100
    purpleHue: [number, number]
    greenHue: [number, number]
  }

  // Geometry
  geometry: {
    upright: "off" | "auto" | "level" | "vertical" | "full" | "guided"
    vertical: number // -100..+100
    horizontal: number // -100..+100
    rotate: number // -45..+45 deg
    aspect: number // -100..+100
    scale: number // 50..150 %
    xOffset: number // -100..+100
    yOffset: number // -100..+100
    flipH: boolean
    flipV: boolean
    /** Hard quarter-turn (CW degrees), independent of the fine `rotate` straighten angle. */
    rotate90: 0 | 90 | 180 | 270
  }
  crop: {
    enabled: boolean
    aspectRatio: CropAspect
    customRatio: [number, number]
    angle: number // -45..+45
    constrainToImage: boolean
    /** Normalized [0,1] crop rect relative to the (rotated) image. */
    rect: { x: number; y: number; width: number; height: number }
  }

  // Healing / Clone (PRD L3.6) — stored with develop settings like Lightroom spots
  retouch: RetouchSpot[]

  // AI (Phase 3 — persisted for forward compatibility, engine treats as off)
  aiEnhance: boolean
  aiNoiseReduction: { enabled: boolean; strength: number }
  aiSuperResolution: { enabled: boolean; scale: 1 | 2 | 4 }

  /** RAW camera profile (ADR-0023): base tone curve + look, applied only to PV2 RAW sources. */
  cameraProfile: {
    id: CameraProfileId
    amount: number // 0..200, 100 = as designed
    /**
     * This photo's own refinement of the default profile ("rona-color"): fitted at the first RAW load so the real
     * decode keeps the camera preview's colour (ADR-0032). Absent until then, and never copied to another photo.
     */
    match?: PhotoMatch
  }

  // LUT
  lut: {
    enabled: boolean
    fileName: string | null
    intensity: number // 0..100
    /** Content hash of the LUT file when it was applied; a re-import under the same name changes it (thumbnails follow). */
    hash?: string
  }
}

/** Bundled camera profiles (ADR-0023). "linear" is the untouched scene-linear rendering (expert/debug). */
export type CameraProfileId = "rona-color" | "rona-neutral" | "linear"

/** Panel identifiers used for partial presets, panel reset, and history labels. */
export type PanelKey =
  | "light"
  | "color"
  | "colorGrading"
  | "hsl"
  | "effects"
  | "detail"
  | "optics"
  | "geometry"
  | "crop"
  | "retouch"
  | "lut"

/** Per-mask local adjustments (relative values; PRD L3.5 "all Light & Color controls"). */
export interface MaskAdjustments {
  exposure: number // -5..+5
  contrast: number // -100..+100
  highlights: number // -100..+100
  shadows: number // -100..+100
  whites: number // -100..+100
  blacks: number // -100..+100
  temp: number // -100..+100 (relative warm/cool)
  tint: number // -100..+100
  saturation: number // -100..+100
  clarity: number // -100..+100
}

/** The curve, saturation and hue sectors a photo's matched profile uses in place of the bundled "rona-color" numbers. */
export interface PhotoMatch {
  curve: { contrast: number; pivot: number; white: number }
  saturation: number
  /** At most two (the shader has two slots). */
  sectors: Array<{ center: number; width: number; hueShift: number; saturation: number }>
}

/** What fitting a RAW to its camera preview found (ADR-0032): its matched profile, and whether the camera shot B&W. */
export interface PhotoLook {
  /** Null when only `monochrome` applies (the bundled curve already has the preview's tone). */
  match: PhotoMatch | null
  /** The preview is black and white (a Monochrome picture style): the RAW follows, as an edit the user can undo. */
  monochrome: boolean
}
