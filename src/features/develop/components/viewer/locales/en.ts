/**
 * English messages of `develop/components/viewer`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "develop.crop-chrome.drag-outside-the-crop": "Drag outside the crop to straighten",
  "develop.crop-chrome.handle-e": "Resize crop, right edge",
  "develop.crop-chrome.handle-n": "Resize crop, top edge",
  "develop.crop-chrome.handle-ne": "Resize crop, top-right corner",
  "develop.crop-chrome.handle-nw": "Resize crop, top-left corner",
  "develop.crop-chrome.handle-s": "Resize crop, bottom edge",
  "develop.crop-chrome.handle-se": "Resize crop, bottom-right corner",
  "develop.crop-chrome.handle-sw": "Resize crop, bottom-left corner",
  "develop.crop-chrome.handle-w": "Resize crop, left edge",
  "develop.crop-toolbar.crop-overlay-guide": "Crop overlay guide",
  "develop.crop-toolbar.guide": "Guide",
  "develop.guide-upright-overlay.apply": "Apply",
  "develop.guide-upright.applied": "Guided upright applied",
  "develop.guide-upright.clamped": "Guides were extreme — correction clamped",
  "develop.guide-upright.clamped-hint": "Draw lines closer to true vertical/horizontal for a subtler fix.",
  "develop.guide-upright.counts": "{vertical} vertical, {horizontal} horizontal",
  "develop.guide-upright.draw": "Draw 2–4 lines along vertical or horizontal features",
  "develop.image-viewer.before": "BEFORE",
  "develop.image-viewer.description":
    "{photo}. {width} × {height} px. {edits, plural, =0 {No edits.} one {# edit applied.} other {# edits applied.}} {view}",
  "develop.image-viewer.dismiss-gpu-notice": "Dismiss GPU notice",
  "develop.image-viewer.gpu-unavailable-reduced-quality": "GPU unavailable — reduced-quality CPU preview",
  "develop.image-viewer.image-viewer": "Image viewer",
  "develop.image-viewer.loading-image": "Loading image…",
  "develop.image-viewer.refining": "Refining…",
  "develop.image-viewer.preview-detail": "Preview detail",
  "develop.image-viewer.raw-preview": "Preview — loading the RAW…",
  "develop.image-viewer.open-failed": "This photo could not be opened.",
  "develop.image-viewer.original-missing":
    "Original file not found: it was moved or deleted outside RONA. This preview is view-only.",
  "develop.image-viewer.retry": "Retry",
  "develop.image-viewer.showing-edited": "Showing the edited version.",
  "develop.image-viewer.showing-original": "Showing the original.",
  "develop.mask-handles.center": "Radial gradient centre",
  "develop.mask-handles.end": "Gradient end point",
  "develop.mask-handles.radius-x": "Radial gradient horizontal radius",
  "develop.mask-handles.radius-y": "Radial gradient vertical radius",
  "develop.mask-handles.start": "Gradient start point",
  "develop.photo-controls.next": "Next photo",
  "develop.photo-controls.previous": "Previous photo",
  "develop.photo-controls.rate": "Rate, label and flag",
  "develop.quick-rating-menu.quick-rating": "Quick rating",
  "develop.retouch-handles.destination": "Spot {number}, destination ring",
  "develop.retouch-handles.moved-destination": "Spot {number} destination {x}%, {y}%",
  "develop.retouch-handles.moved-source": "Spot {number} source {x}%, {y}%",
  "develop.retouch-handles.source": "Spot {number}, source ring",
  "develop.retouch-panel.hint-spot": "Tap what you want to remove",
  "develop.retouch-panel.hint-redeye": "Tap each red eye",
  "develop.zoom-controls.fit-to-screen": "Fit to screen",
  "develop.zoom-controls.zoom-in": "Zoom in",
  "develop.zoom-controls.zoom-out": "Zoom out",
  "develop.zoom-controls.zoom-to-100": "Zoom to 100%",
  "develop.zoom-controls.zoom-to-100-at": "{percent}%, Zoom to 100%",
  "common.color-label-2": "Color label"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_viewer: typeof en
  }
}
