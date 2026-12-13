/**
 * English messages of `develop/components/masking/panel`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "masking.geometry.direction": "Direction",
  "masking.geometry.feather": "Feather",
  "masking.geometry.legend": "Gradient position and size",
  "masking.geometry.radius-x": "Radius X",
  "masking.geometry.radius-y": "Radius Y",
  "masking.geometry.x": "X",
  "masking.geometry.y": "Y",
  "masking.mask-card.adjustments-come-from-the":
    "Adjustments come from the group's base mask — this mask only shapes the coverage.",
  "masking.mask-card.combine": "Combine",
  "masking.mask-card.combine-add": "Add",
  "masking.mask-card.combine-intersect": "Intersect",
  "masking.mask-card.combine-mode": "Combine mode",
  "masking.mask-card.combine-new": "New mask",
  "masking.mask-card.combine-subtract": "Subtract",
  "masking.mask-card.combines-into-group": "Combines into the group above ({mode})",
  "masking.mask-card.delete": "Delete mask {name}",
  "masking.mask-card.erase": "Erase",
  "masking.mask-card.flow": "Flow",
  "masking.mask-card.hide": "Hide mask {name}",
  "masking.mask-card.invert": "Invert mask {name}",
  "masking.mask-card.paint-with-k": "Paint with K",
  "masking.mask-card.shape": "Shape",
  "masking.mask-card.show": "Show mask {name}",
  "masking.mask-sliders.reset": "Reset {label}",
  "masking.mask-sliders.value": "{label} value",
  "masking.masking-panel.adjust-its-sliders-to": "Adjust its sliders to apply local edits.",
  "masking.masking-panel.ai": "AI",
  "masking.masking-panel.ai-mask-failed": "AI mask failed",
  "masking.masking-panel.ai-masks-on-device": "AI Masks — on-device",
  "masking.masking-panel.brush": "Brush",
  "masking.masking-panel.clear-all-masks": "Clear all",
  "masking.masking-panel.confirm-clear": "Remove all masks from this image?",
  "masking.masking-panel.create-mask": "Create mask",
  "masking.masking-panel.detects-and-segments-the": "Detects and segments the main subject automatically",
  "masking.masking-panel.inverse-of-the-detected": "Inverse of the detected subject",
  "masking.masking-panel.mask-created": "{name} created",
  "masking.masking-panel.no-masks-yet-create": "No masks yet. Create one to apply local adjustments.",
  "masking.masking-panel.select-background": "Select background",
  "masking.masking-panel.select-subject": "Select subject",
  "masking.masking-panel.shift-m": "Shift+M",
  "masking.masking-panel.show-overlay": "Overlay",
  "common.label-with-unit": "{label} ({unit})",
  "common.clear": "Clear all"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_masking_panel: typeof en
  }
}
