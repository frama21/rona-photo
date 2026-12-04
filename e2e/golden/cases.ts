/**
 * Golden render cases (SRS-ENG-002). Pure JSON-able data: the harness merges each
 * `settings` onto the engine defaults, so this file imports nothing from `src/` and
 * stays valid while the code under test is being restructured.
 */
interface MaskSpec {
  kind: "linear" | "radial" | "brush" | "ai-subject"
  /** Fields merged onto the factory default for the kind (e.g. x0, cx, strokes). */
  props?: Record<string, unknown>
  adjustments?: Record<string, number>
}

interface GoldenCase {
  id: string
  /** Deep-partial EditSettings. */
  settings?: Record<string, unknown>
  masks?: MaskSpec[]
  /** Load the synthetic warm-shift 3D LUT with this many samples per axis. Default 16. */
  lut?: boolean | number
  /** Render from a synthetic PV2 linear RAW source instead of the sRGB bitmap (ADR-0022/0023). */
  linear?: boolean
  /** Detail scale for this render (ADR-0049); absent = 1, Develop's own scale. */
  detailScale?: number
  /** Backends on which the v1.3.0 output is a known defect: recorded, not blessed (found during the P0 audit). */
  knownDefect?: Partial<Record<"webgl2" | "webgpu", string>>
}

const hsl = (range: string, v: { hue?: number; sat?: number; lum?: number }) => ({
  hsl: { [range]: { hue: v.hue ?? 0, saturation: v.sat ?? 0, luminance: v.lum ?? 0 } }
})

export const CASES: GoldenCase[] = [
  { id: "neutral" },
  { id: "exposure-plus", settings: { exposure: 1.5 } },
  { id: "exposure-minus", settings: { exposure: -1.5 } },
  { id: "white-balance", settings: { temp: 3800, tint: 30 } },
  { id: "contrast-vibrance", settings: { contrast: 40, vibrance: 50, saturation: -15 } },
  { id: "tone-zones", settings: { highlights: -60, shadows: 50, whites: 25, blacks: -30 } },
  { id: "hsl", settings: { ...hsl("red", { hue: 20, sat: 40 }), ...hsl("blue", { lum: -40, sat: -30 }) } },
  { id: "monochrome", settings: { monochrome: true, contrast: 20 } },
  {
    id: "color-grading",
    settings: {
      colorGrading: {
        shadows: { hue: 220, sat: 40, lum: 0 },
        highlights: { hue: 40, sat: 35, lum: 0 },
        blending: 60,
        balance: 10
      }
    }
  },
  { id: "lut", lut: true, settings: { lut: { enabled: true, fileName: "golden.cube", intensity: 80 } } },
  {
    id: "lut-17-unaligned",
    lut: 17,
    settings: { lut: { enabled: true, fileName: "golden17.cube", intensity: 80 } }
  },
  { id: "clarity-dehaze", settings: { clarity: 60, dehaze: 40 } },
  { id: "vignette", settings: { vignette: { amount: -50, midpoint: 40, feather: 60, roundness: 0 } } },
  { id: "grain", settings: { grain: { amount: 50, size: 40, roughness: 50 } } },
  { id: "sharpen", settings: { sharpening: { amount: 90, radius: 1.2, detail: 40, masking: 0 } } },
  {
    id: "noise-reduction",
    settings: {
      noiseReduction: { luminance: 60, luminanceDetail: 50, luminanceContrast: 0, color: 50, colorDetail: 50 }
    }
  },
  {
    id: "lens-optics",
    settings: {
      lensProfile: {
        enabled: true,
        make: "",
        model: "",
        distortion: 20,
        caRed: 10,
        caBlue: -10,
        vignetteAmount: 30,
        vignetteMidpoint: 50
      }
    }
  },
  { id: "geometry-rotate-flip", settings: { geometry: { rotate: 8, flipH: true, rotate90: 90 } } },
  { id: "geometry-keystone", settings: { geometry: { vertical: 30, horizontal: -15, scale: 105 } } },
  {
    id: "crop",
    settings: { crop: { enabled: true, aspectRatio: "1:1", rect: { x: 0.2, y: 0.1, width: 0.6, height: 0.8 } } }
  },
  {
    id: "retouch-clone",
    settings: {
      retouch: [
        {
          id: "r1",
          mode: "clone",
          srcX: 0.25,
          srcY: 0.3,
          dstX: 0.7,
          dstY: 0.6,
          radius: 0.08,
          feather: 30,
          opacity: 100
        }
      ]
    }
  },
  {
    id: "mask-linear",
    masks: [
      {
        kind: "linear",
        props: { x0: 0.5, y0: 0.1, x1: 0.5, y1: 0.7 },
        adjustments: { exposure: -1.2, saturation: -30 }
      }
    ]
  },
  {
    id: "mask-radial",
    masks: [
      {
        kind: "radial",
        props: { cx: 0.5, cy: 0.5, rx: 0.3, ry: 0.2, angle: 30, feather: 60 },
        adjustments: { exposure: 1, temp: 30 }
      }
    ]
  },
  {
    id: "mask-brush",
    knownDefect: {
      webgpu:
        "ENV: WebGPU uploads the rasterised brush canvas via copyExternalImageToTexture, which SwiftShader cannot do (stroke missing). Verify on a real GPU."
    },
    masks: [
      {
        kind: "brush",
        props: {
          strokes: [
            {
              points: [
                { x: 0.2, y: 0.3 },
                { x: 0.5, y: 0.5 },
                { x: 0.8, y: 0.35 }
              ],
              size: 0.12,
              feather: 50,
              flow: 100,
              erase: false
            }
          ]
        },
        adjustments: { exposure: 0.8, clarity: 40 }
      }
    ]
  },
  {
    id: "mask-ai-bitmap",
    masks: [
      { kind: "ai-subject", props: { bitmapRef: "synthetic" }, adjustments: { exposure: -1, saturation: 40 } }
    ]
  },
  {
    id: "mask-compound",
    masks: [
      { kind: "radial", props: { cx: 0.5, cy: 0.5, rx: 0.4, ry: 0.3, feather: 30 }, adjustments: { exposure: 1 } },
      { kind: "linear", props: { combineMode: "subtract", x0: 0.5, y0: 0.4, x1: 0.5, y1: 0.8 } }
    ]
  },
  {
    id: "combo-everything",
    lut: true,
    settings: {
      exposure: 0.4,
      contrast: 20,
      highlights: -30,
      temp: 6200,
      vibrance: 25,
      clarity: 25,
      vignette: { amount: -25, midpoint: 50, feather: 50, roundness: 0 },
      grain: { amount: 25, size: 30, roughness: 50 },
      lut: { enabled: true, fileName: "golden.cube", intensity: 40 }
    },
    masks: [
      {
        kind: "radial",
        props: { cx: 0.4, cy: 0.5, rx: 0.3, ry: 0.3, feather: 50 },
        adjustments: { exposure: 0.5 }
      }
    ]
  },
  // Seam stress (tiled export, ADR-0026): spatial kernels, geometry and masks crossing tile edges.
  {
    id: "seam-detail",
    settings: {
      clarity: 80,
      sharpening: { amount: 120, radius: 2.5, detail: 60, masking: 0 },
      noiseReduction: { luminance: 60, luminanceDetail: 30, luminanceContrast: 20, color: 50, colorDetail: 50 }
    }
  },
  {
    id: "seam-geometry",
    settings: {
      crop: { enabled: true, angle: 12, rect: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 } },
      geometry: { vertical: 25, horizontal: 10 },
      lensProfile: {
        enabled: true,
        make: "",
        model: "",
        distortion: -35,
        caRed: 25,
        caBlue: -25,
        vignetteAmount: 0,
        vignetteMidpoint: 50
      }
    }
  },
  {
    id: "seam-masks",
    masks: [
      {
        kind: "radial",
        props: { cx: 0.3, cy: 0.45, rx: 0.25, ry: 0.35, angle: 20, feather: 70 },
        adjustments: { exposure: 0.8 }
      },
      { kind: "linear", props: { x0: 0.1, y0: 0.2, x1: 0.9, y1: 0.8 }, adjustments: { temp: 40, saturation: 30 } },
      {
        kind: "radial",
        props: { cx: 0.7, cy: 0.5, rx: 0.2, ry: 0.2, feather: 40, refineSmooth: 60, refineExpand: 30 },
        adjustments: { exposure: -1, clarity: 50 }
      }
    ]
  },
  {
    id: "seam-heal-corner",
    settings: {
      retouch: [
        {
          id: "h1",
          mode: "heal",
          srcX: 0.4,
          srcY: 0.55,
          dstX: 64 / 480,
          dstY: 64 / 320,
          radius: 0.04,
          feather: 40,
          opacity: 100
        },
        {
          id: "c1",
          mode: "clone",
          srcX: 0.8,
          srcY: 0.7,
          dstX: 257 / 480,
          dstY: 128 / 320,
          radius: 0.05,
          feather: 20,
          opacity: 90
        }
      ]
    }
  },
  { id: "seam-grain", settings: { grain: { amount: 100, size: 70, roughness: 80 } } },
  {
    id: "seam-post-crop-vignette",
    settings: {
      crop: { enabled: true, rect: { x: 0.15, y: 0.05, width: 0.7, height: 0.9 } },
      vignette: { amount: -80, midpoint: 20, feather: 80, roundness: -40 }
    }
  },
  // PV2 RAW path (synthetic linear source, see harness makeLinearSource)
  { id: "pv2-rona-color", linear: true },
  { id: "pv2-rona-neutral", linear: true, settings: { cameraProfile: { id: "rona-neutral", amount: 100 } } },
  { id: "pv2-linear", linear: true, settings: { cameraProfile: { id: "linear", amount: 100 } } },
  {
    id: "pv2-edit-amount",
    linear: true,
    settings: {
      exposure: 0.5,
      temp: 6500,
      tint: 10,
      contrast: 15,
      cameraProfile: { id: "rona-color", amount: 150 }
    }
  },
  // ADR-0049: the scaled detail path (Gaussian blur, scaled radius and grain cell) at a thumbnail-like and an export-like scale.
  {
    id: "detail-scale-half",
    detailScale: 0.5,
    settings: {
      sharpening: { amount: 90, radius: 1.2, detail: 40, masking: 0 },
      clarity: 60,
      grain: { amount: 50, size: 40, roughness: 50 },
      noiseReduction: { luminance: 60, luminanceDetail: 50, luminanceContrast: 0, color: 50, colorDetail: 50 }
    }
  },
  {
    id: "detail-scale-3",
    detailScale: 3,
    settings: {
      sharpening: { amount: 90, radius: 1.2, detail: 40, masking: 0 },
      clarity: 60,
      grain: { amount: 50, size: 40, roughness: 50 },
      noiseReduction: { luminance: 60, luminanceDetail: 50, luminanceContrast: 0, color: 50, colorDetail: 50 }
    }
  }
]
