/** Rough device class for effort hints (UI/UX §5.3 "estimated effort note on slow devices"). */
interface NavigatorHints {
  hardwareConcurrency?: number
  deviceMemory?: number
}

export function isSlowDevice(nav: NavigatorHints = navigator as unknown as NavigatorHints): boolean {
  const cores = nav.hardwareConcurrency ?? 8
  const memory = nav.deviceMemory ?? 8
  return cores <= 4 || memory <= 4
}
