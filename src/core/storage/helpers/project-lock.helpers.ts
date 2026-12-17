/**
 * Runs a job while no other tab of this browser reads or writes the same project's database.
 * @param projectId - The project.
 * @param job - The work.
 * @returns The job's result. Without Web Locks (plain HTTP) it runs unguarded: the version check is then the only net.
 */
export function withProjectLock<T>(projectId: string, job: () => Promise<T>): Promise<T> {
  return navigator.locks ? (navigator.locks.request(`rona-db:${projectId}`, job) as Promise<T>) : job()
}
