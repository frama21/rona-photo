/**
 * Screen-reader announcements (SDD §10, WCAG 4.1.3 status messages): two always-mounted live regions, polite and
 * assertive, fed by `announce()` from anywhere — components, store subscribers, engine callbacks. Mount
 * <AnnouncerRegions /> once at the app root. Setting the same message twice in a row still announces (a zero-width
 * suffix flips), and each message clears itself so the region does not accumulate stale text.
 */

import { useSyncExternalStore } from "react"
import { getAnnouncerState, subscribe } from "./services/announcer.service"

export function AnnouncerRegions() {
  const s = useSyncExternalStore(subscribe, getAnnouncerState, getAnnouncerState)
  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {s.polite}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {s.assertive}
      </div>
    </>
  )
}
