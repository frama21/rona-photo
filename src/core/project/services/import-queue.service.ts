/** One import at a time: the next one counts the limit and the duplicates from what the previous one left. */
import { serialQueue } from "@/core/helpers"
import { IMPORT_LEFT } from "../constants"

/**
 * Creates the import queue of one tab.
 * @returns The queue.
 */
export function createImportQueue() {
  const inTurn = serialQueue()
  /** The imports that run or wait, by operation. */
  const jobs = new Map<string, { projectId: string; controller: AbortController }>()
  return {
    /**
     * Whether any import runs or waits.
     * @returns True while one does.
     */
    busy: (): boolean => jobs.size > 0,

    /**
     * Whether files are being imported into a project (or wait to be).
     * @param projectId - The project.
     * @returns True while they are.
     */
    has: (projectId: string | null): boolean => [...jobs.values()].some(i => i.projectId === projectId),

    /** Stops every import because its project is being left. Photos already added stay. */
    stop(): void {
      for (const { controller } of jobs.values()) controller.abort(IMPORT_LEFT)
    },

    /**
     * Runs an import after the ones asked for before it.
     * @param id - The operation.
     * @param projectId - The project the photos are for.
     * @param controller - What stops it.
     * @param job - The import.
     * @returns The job's result.
     */
    async run<T>(id: string, projectId: string, controller: AbortController, job: () => Promise<T>): Promise<T> {
      jobs.set(id, { projectId, controller })
      try {
        return await inTurn(job)
      } finally {
        jobs.delete(id)
      }
    }
  }
}
