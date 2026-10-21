/**
 * The scroll behaviour to use for programmatic scrolling: instant when the user prefers reduced motion, otherwise smooth.
 * (CSS can't reach `scrollIntoView`/`scrollBy` options, so the CSS-only reduced-motion override doesn't cover them.)
 * @returns `"auto"` or `"smooth"`.
 */
export function scrollBehavior(): ScrollBehavior {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth"
}
