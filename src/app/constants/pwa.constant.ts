/** How often an open tab asks the server for a new build (a long-lived editor tab would otherwise never see one). */
export const UPDATE_CHECK_MS = 60 * 60 * 1000

/** Returning to the tab checks again, but not more often than this. */
export const VISIBLE_CHECK_MIN_MS = 5 * 60 * 1000

/** Set just before an update reloads the page, so the new build can confirm it. */
export const UPDATING_KEY = "lumen:updating"
