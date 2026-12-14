/**
 * Resolve a numeric value at a dot-path, e.g. "vignette.amount".
 * @param obj - The settings object.
 * @param path - Dot-separated path.
 * @returns The number, or 0 when missing.
 */
export function getByPath(obj: unknown, path: string): number {
  let cur: unknown = obj
  for (const key of path.split(".")) {
    if (cur == null || typeof cur !== "object") return 0
    cur = (cur as Record<string, unknown>)[key]
  }
  return typeof cur === "number" ? cur : 0
}
