/**
 * Creates a queue that runs async jobs one at a time, in call order. A job that fails rejects its own caller and does
 * not stop the jobs behind it.
 * @returns Adds a job to the queue and resolves with its result.
 */
export function serialQueue(): <T>(job: () => T | Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve()
  return job => {
    const result = tail.then(job)
    tail = result.catch(() => undefined)
    return result
  }
}
