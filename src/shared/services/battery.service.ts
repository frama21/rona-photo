/** Low-battery hint for background work (best effort: the Battery API exists in Chromium only). */

import { LOW_BATTERY_LEVEL } from "@/shared/constants/battery.constants"
import type { BatteryManager } from "@/shared/types/battery.types"

let low = false
let watching = false

/**
 * Starts following the battery once; later reads are synchronous.
 */
function watch() {
  watching = true
  const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManager> }
  nav
    .getBattery?.()
    .then(b => {
      /** Re-reads the level and charging state. */
      const update = () => {
        low = !b.charging && b.level < LOW_BATTERY_LEVEL
      }
      update()
      b.addEventListener("levelchange", update)
      b.addEventListener("chargingchange", update)
    })
    .catch(() => undefined)
}

/**
 * Whether the battery is low and not charging. False where the Battery API is missing or has not answered yet.
 * @returns True when optional background work should be skipped.
 */
export function isBatteryLow(): boolean {
  if (!watching) watch()
  return low
}
