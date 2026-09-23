/** Responsive breakpoints (UID §5.4). */
export const BREAKPOINTS = {
  xs: 0,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  "2xl": 1536
} as const

export type Breakpoint = keyof typeof BREAKPOINTS

/**
 * Desktop layout needs at least this width AND a fine primary pointer; phones and touch tablets (any orientation) get
 * the mobile layout. Mirrors the `md` variant in globals.css.
 */
export const MOBILE_MAX = BREAKPOINTS.lg
export const DESKTOP_QUERY = `(min-width: ${MOBILE_MAX}px) and (pointer: fine)`
export const TABLET_MAX = BREAKPOINTS.xl // < 1280px = tablet layout
