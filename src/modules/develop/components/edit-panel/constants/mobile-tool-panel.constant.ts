/**
 * Panels behind each non-Edit bottom-nav tab (UID §8.2). A tab with more than one panel shows them as chips, so
 * nothing is ever a drill-down that needs a Back button. Keys match the bottom-nav section ids (see MobileToolbar).
 */
export const GROUPS: Record<string, string[]> = {
  masks: ["masking"],
  presets: ["presets", "lut", "history"],
  crop: ["crop", "geometry"]
}
