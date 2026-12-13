/**
 * English messages of `develop/components/edit-panel`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "develop.adjustment-panel.confirm-reset": "Reset all settings for this photo?",
  "develop.adjustment-panel.reset-all": "Reset all",
  "develop.adjustment-panel.snapshot": "Snapshot",
  "develop.adjustment-panel.snapshot-created": 'Snapshot "{name}" created',
  "develop.adjustment-panel.snapshot-name": "Snapshot name",
  "develop.adjustment-slider.reset": "Reset {label}",
  "develop.adjustment-slider.value": "{label} value",
  "develop.color-wheel.field": "{label} {field}",
  "develop.color-wheel.field-hue": "hue",
  "develop.color-wheel.field-lum": "luminance",
  "develop.color-wheel.field-sat": "saturation",
  "develop.color-wheel.hue-saturation": "{label} hue and saturation",
  "develop.color-wheel.luminance": "{label} luminance",
  "develop.crop-panel.field-height": "Height",
  "develop.crop-panel.field-width": "Width",
  "develop.crop-panel.field-x": "X",
  "develop.crop-panel.field-y": "Y",
  "develop.curve.reset": "Reset {mode}",
  "develop.profile.rona-color": "RONA Color",
  "develop.profile.rona-color-matched": "RONA Color, matched to camera",
  "develop.profile.rona-neutral": "RONA Neutral",
  "develop.profile.linear": "Linear",
  "develop.panel-registry.color-mix": "Color mix",
  "develop.panel-registry.grading": "Grading",
  "develop.panel.geometry": "Geometry",
  "develop.panel.hsl": "HSL",
  "develop.adjustment-panel.snapshot-save": "Save"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_editPanel: typeof en
  }
}
