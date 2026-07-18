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

export const MOBILE_MAX = BREAKPOINTS.md // < 768px = mobile layout
export const TABLET_MAX = BREAKPOINTS.xl // < 1280px = tablet layout
