import { decodePriorityChanged } from "@/core/codecs/decode/services"
import type { DecodePriority } from "@/core/codecs/decode/types"
import type { ImageRecord } from "@/core/entities/image-record"
import type { Inflight } from "@/core/render/types"

/**
 * Runs `start` for a photo unless a load of it is already in progress, in which case it joins that one. A caller
 * with a signal takes part only while it is interested: when every caller has walked away the load is aborted. A
 * foreground caller (level 0) promotes a background load it joins, so the decode queue ranks it first.
 * @param loads - The loads in progress of this kind.
 * @param image - The photo.
 * @param signal - Aborted when the caller no longer needs the result (omit for a caller that always does).
 * @param start - Starts the load with its abort signal and priority.
 * @param level - 0 (default) when someone waits for the result; 1 for a read-ahead.
 * @returns The load's result.
 */
export function join<T>(
  loads: Map<string, Inflight<T>>,
  image: ImageRecord,
  signal: AbortSignal | undefined,
  start: (abort: AbortSignal, priority: DecodePriority) => Promise<T>,
  level = 0
): Promise<T> {
  let entry = loads.get(image.id)
  if (!entry) {
    const abort = new AbortController()
    const priority = { level }
    const promise = start(abort.signal, priority).finally(() => loads.delete(image.id))
    entry = { promise, users: 0, abort, priority }
    loads.set(image.id, entry)
  } else if (level === 0 && entry.priority.level > 0) {
    entry.priority.level = 0
    decodePriorityChanged()
  }
  const joined = entry
  if (signal) {
    joined.users++
    signal.addEventListener(
      "abort",
      () => {
        if (--joined.users <= 0) joined.abort.abort()
      },
      { once: true }
    )
  } else {
    joined.users = Number.POSITIVE_INFINITY // someone always needs it: never abort
  }
  return joined.promise
}
