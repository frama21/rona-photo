/**
 * The app's one responsive split (UID §5.4, ADR-0042). The work screen is the desktop layout from this width up and the phone layout below it (design guide, AppShell):
 * the width alone decides, never the pointer. Mirrors the `md` variant in globals.css.
 */
const WORK_SCREEN_MIN = 720
export const DESKTOP_QUERY = `(min-width: ${WORK_SCREEN_MIN}px)`
