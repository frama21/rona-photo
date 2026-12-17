import { ARROW_STEP } from "../constants"

/**
 * Where a key press moves the focus in the section tabs: arrows step (and wrap), Home and End jump to the ends.
 * @param key - The pressed key.
 * @param index - The current tab.
 * @param last - The index of the last tab.
 * @returns The tab to go to, or null for any other key.
 */
export function tabTarget(key: string, index: number, last: number): number | null {
  if (key === "Home") return 0
  if (key === "End") return last
  const step = ARROW_STEP.get(key)
  return step === undefined ? null : (index + step + last + 1) % (last + 1)
}
