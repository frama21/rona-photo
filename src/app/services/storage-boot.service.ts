/** What storage does at app start: picks the backend and clears what a dead tab left behind. */
import { cleanupExportScratch, initStorage } from "@/core/storage/services"

/**
 * Call once at app start.
 * @param keepOutputsOf - An interrupted export batch that can resume: its finished files are kept.
 */
export function bootStorage(keepOutputsOf: string | null): void {
  void initStorage()
  // Temporary export files left by a crashed or closed tab (source tile caches, unshared outputs).
  void cleanupExportScratch(undefined, keepOutputsOf)
}
