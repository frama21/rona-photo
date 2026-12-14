/**
 * The app's one responsive split (UID §5.4, ADR-0042 as amended): the desktop layout needs at least this width AND a fine
 * primary pointer; phones and touch tablets (any orientation) get the phone layout. Mirrors the `md` variant in globals.css.
 */
const DESKTOP_MIN = 1024
export const DESKTOP_QUERY = `(min-width: ${DESKTOP_MIN}px) and (pointer: fine)`
