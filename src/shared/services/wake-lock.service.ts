let sentinel: WakeLockSentinel | null = null
let wanted = false

/** Re-acquires the lock when the page becomes visible again (the browser drops it while hidden). */
function onVisibility(): void {
  if (wanted && document.visibilityState === "visible" && !sentinel) void acquire()
}

/** Requests a screen wake lock; unsupported or refused is fine (the export still runs, the screen may sleep). */
async function acquire(): Promise<void> {
  try {
    sentinel = (await navigator.wakeLock?.request("screen")) ?? null
    sentinel?.addEventListener("release", () => (sentinel = null))
  } catch {
    sentinel = null
  }
}

/** Keeps the screen on while an export runs; re-acquired after the tab returns to the foreground. */
export function holdScreenAwake(): void {
  if (wanted) return
  wanted = true
  document.addEventListener("visibilitychange", onVisibility)
  void acquire()
}

/** Lets the screen sleep again. */
export function releaseScreenAwake(): void {
  wanted = false
  document.removeEventListener("visibilitychange", onVisibility)
  void sentinel?.release().catch(() => undefined)
  sentinel = null
}
