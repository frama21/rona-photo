/**
 * English messages of `develop/components/edit-panel/components/panels`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "ai.enhance-panel.tab": "AI",
  "develop.color-panel.auto-wb": "Auto WB",
  "develop.color-panel.auto-wb-unavailable": "Auto WB unavailable",
  "develop.color-panel.auto-white-balance-failed": "Auto white balance failed",
  "develop.color-panel.as-shot": "As shot: {kelvin} K, tint {tint}",
  "develop.color-panel.wb-preview": "White balance is approximate until the RAW has loaded.",
  "develop.crop-panel.constrain-to-image": "Constrain to image",
  "develop.crop-panel.crop-tool-r-drag":
    "Crop tool (R): drag inside to move, handles to resize, outside to straighten. Enter applies, Escape cancels.",
  "develop.crop-panel.custom-aspect-height": "Custom aspect height",
  "develop.crop-panel.custom-aspect-width": "Custom aspect width",
  "develop.crop-panel.enable-crop": "Enable crop",
  "develop.crop-panel.position-size": "Crop position and size (px)",
  "develop.geometry-panel.auto-and-level-detect":
    "Auto and Level detect the horizon from image edges. Guided lets you draw 2–4 lines for perspective correction. Full auto-perspective is planned.",
  "develop.geometry-panel.auto-upright": "Auto upright",
  "develop.geometry-panel.auto-upright-failed": "Auto upright failed",
  "develop.geometry-panel.auto-upright-unavailable": "Auto upright unavailable",
  "develop.geometry-panel.corrected-horizon": "Corrected {angle}° horizon tilt.",
  "develop.geometry-panel.detected-low-confidence": "Detected {angle}° tilt at low confidence.",
  "develop.geometry-panel.flip-h": "Flip H",
  "develop.geometry-panel.flip-v": "Flip V",
  "develop.geometry-panel.horizon-unclear-adjust-manually": "Horizon unclear — adjust manually",
  "develop.geometry-panel.horizontal": "Horizontal",
  "develop.geometry-panel.perspective-estimation-planned": "Perspective estimation planned",
  "develop.geometry-panel.rotate": "Rotate",
  "develop.geometry-panel.upright-mode": "Upright mode",
  "develop.geometry-panel.vertical": "Vertical",
  "develop.geometry-panel.x-offset": "X Offset",
  "develop.geometry-panel.y-offset": "Y Offset",
  "develop.curve.edited": "edited",
  "develop.light-panel.auto": "Auto",
  "develop.light-panel.auto-enhance-failed": "Auto enhance failed",
  "develop.light-panel.auto-enhance-unavailable": "Auto enhance unavailable",
  "develop.lut-panel.import-lut-cube-3dl": "Import LUT… (.cube, .3dl)",
  "develop.lut-panel.remove": "Remove LUT {file}",
  "develop.optics-panel.ca-summary": "CA R {red}, B {blue}",
  "develop.optics-panel.chromatic-aberration-removed": "Chromatic aberration removed",
  "develop.optics-panel.defringe-enable": "Enable defringe to remove purple/green colour fringing.",
  "develop.optics-panel.defringe-note":
    "Removes purple and green colour fringing along high-contrast edges. Hue-range controls are not exposed yet.",
  "develop.optics-panel.lens": "Lens",
  "develop.optics-panel.lens-enable": "Enable lens profile to apply corrections.",
  "develop.optics-panel.lens-note":
    "Manual distortion, chromatic aberration and vignetting correction. Automatic per-lens profiles are planned.",
  "develop.optics-panel.lens-profile": "Lens profile",
  "develop.optics-panel.remove-ca": "Remove chromatic aberration",
  "develop.optics-panel.remove-ca-unavailable": "Remove CA unavailable",
  "develop.optics-panel.remove-chromatic-aberration-failed": "Remove chromatic aberration failed",
  "develop.panel-chrome.reset": "Reset {panel} settings",
  "develop.panel-chrome.reset-tooltip": "Reset {panel}",
  "develop.retouch-panel.brush-size": "Brush size",
  "develop.retouch-panel.caption-redeye":
    "Click each red pupil. The circle only has to cover the eye — the red is found within it.",
  "develop.retouch-panel.caption-spot":
    "Click the photo to place a spot, then drag either ring. Alt+click removes one.",
  "develop.retouch-panel.clear-all": "Clear all",
  "develop.retouch-panel.delete-spot": "Delete spot {number}",
  "develop.retouch-panel.field-offset-x": "Source ΔX",
  "develop.retouch-panel.field-offset-y": "Source ΔY",
  "develop.retouch-panel.field-x": "X",
  "develop.retouch-panel.field-y": "Y",
  "develop.retouch-panel.heal-is-q-red": "Heal is Q, Red Eye is Shift+Q.",
  "develop.retouch-panel.no-retouch-spots-yet": "No retouch spots yet.",
  "develop.retouch-panel.position": "Spot {number} position (% of the image)",
  "develop.retouch-panel.retouch-tool": "Retouch tool",
  "develop.retouch-panel.spot": "Spot {number}",
  "develop.retouch-panel.spot-field": "{spot}: {label} (%)",
  "develop.retouch-panel.spot-count": "{count, plural, one {# spot} other {# spots}}",
  "develop.retouch-panel.undo-last": "Undo last",
  "develop.optics-panel.enabled": "Enabled",
  "common.could-not-load": "Could not load image pixels."
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_editPanel_panels: typeof en
  }
}
