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

/** Wheel delta (px) per slider step once focused: one mouse-wheel notch (~100 px) moves two steps, a trackpad glides. */
export const WHEEL_STEP_PX = 50

/** ms without wheel input before a wheel edit commits. */
export const WHEEL_SETTLE_MS = 250
