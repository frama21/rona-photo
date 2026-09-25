export const HANDLED_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End"
])

/** px a touch must travel sideways (and more than vertically) before it drags the slider instead of scrolling. */
export const TOUCH_SLOP = 8
