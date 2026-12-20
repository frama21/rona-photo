/** The focus ring of the suite: two layers, so it reads on any colour. */
export const FOCUS_RING = "focus-visible:shadow-[0_0_0_2px_var(--focus-inner),0_0_0_4px_var(--focus-outer)]"

/**
 * The rainbow ring of the "custom colour" swatch (a conic gradient cut to a ring by a mask). The ring's width is
 * `--ring`: 5 px while empty, 2 px once it holds the chosen colour. Place it `relative` parent, `size-*` rounded.
 */
export const RAINBOW_RING =
  "absolute inset-0 rounded-full bg-(image:--picker-rainbow) [mask:radial-gradient(farthest-side,transparent_calc(100%_-_var(--ring)),black_calc(100%_-_var(--ring)_+_0.5px))]"

/** The round thumb of the picker's area and hue slider: a white ring with thin dark lines, readable on any colour. */
export const THUMB_CLASS =
  "pointer-events-none absolute box-border size-(--cp-thumb) -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-(color:--picker-white) shadow-[0_0_0_1px_var(--picker-thumb-outer),inset_0_0_0_1px_var(--picker-thumb-inner)]"
