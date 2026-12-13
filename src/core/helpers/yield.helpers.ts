import { YIELD_BUDGET_MS } from "@/core/constants/yield.constants"

/**
 * Lets the browser run pending input, paint and timers before the caller continues.
 * @returns A promise that resolves after the main thread has been yielded.
 */
export function yieldToMain(): Promise<void> {
  const sched = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler
  if (sched?.yield) return sched.yield()
  return new Promise(resolve => setTimeout(resolve, 0))
}

/**
 * A time slicer for a long synchronous loop: call `tick()` once per iteration; it yields to the main thread
 * whenever the slice used up {@link YIELD_BUDGET_MS}.
 * @returns The `tick` function.
 */
export function createSlicer(): () => Promise<void> {
  let sliceStart = performance.now()
  return async () => {
    if (performance.now() - sliceStart < YIELD_BUDGET_MS) return
    await yieldToMain()
    sliceStart = performance.now()
  }
}
