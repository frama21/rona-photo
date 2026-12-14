/**
 * Whether the user wants less motion: the app's own Reduce animations switch (Settings ▸ Appearance, mirrored on
 * `<html data-reduce-motion>` by `ThemeProvider`) or the OS `prefers-reduced-motion` setting (the switch only adds to
 * the OS preference, never overrides it; ThemeProvider mirrors both onto the attribute). CSS follows the attribute through globals.css (fades stay, movement goes); JS-driven
 * motion (WAAPI, `scrollIntoView`, View Transitions, tweens) has to ask here.
 * @returns True when motion should be minimal.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false
  return (
    document.documentElement.dataset.reduceMotion === "true" ||
    !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  )
}

/**
 * The scroll behaviour to use for programmatic scrolling: instant when the user prefers reduced motion, otherwise smooth.
 * (CSS can't reach `scrollIntoView`/`scrollBy` options, so the CSS-only reduced-motion override doesn't cover them.)
 * @returns `"auto"` or `"smooth"`.
 */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? "auto" : "smooth"
}

/**
 * The motion tokens as numbers, for animations driven from JS (WAAPI) so they match the CSS ones.
 * @returns `fast`/`base` durations in ms and the easing curve.
 */
export function readMotionTokens(): { fast: number; base: number; easing: string } {
  const style = getComputedStyle(document.documentElement)
  /**
   * One duration token in ms.
   * @param name - The custom property.
   * @param fallback - Used when it is unset or unparsable.
   * @returns The duration.
   */
  const ms = (name: string, fallback: number) => Number.parseFloat(style.getPropertyValue(name)) || fallback
  return {
    fast: ms("--dur-fast", 120),
    base: ms("--dur-base", 180),
    easing: style.getPropertyValue("--ease-out").trim() || "cubic-bezier(0.23, 1, 0.32, 1)"
  }
}
