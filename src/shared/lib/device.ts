/** Rough device class for effort hints (UI/UX §5.3 "estimated effort note on slow devices"). */
interface NavigatorHints {
  hardwareConcurrency?: number
  deviceMemory?: number
}

/**
 * Treats a device as low-end when it reports 4 or fewer cores or 4 GB or less of memory.
 * @param nav - The navigator hints (injectable for tests).
 * @returns True for a slow device.
 */
export function isSlowDevice(nav: NavigatorHints = navigator as unknown as NavigatorHints): boolean {
  const cores = nav.hardwareConcurrency ?? 8
  const memory = nav.deviceMemory ?? 8
  return cores <= 4 || memory <= 4
}
