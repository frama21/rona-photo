import { createDefaultEditSettings, type EditSettings } from "@/shared/entities/edit-settings"
import { isObj, type McpParsed } from "@/shared/entities/mcp-bridge"

/**
 * Folds a patch into a template of the same shape, key by key: nested objects merge, everything else is replaced when it
 * has the same kind of value. Unknown keys and values of the wrong kind are rejected.
 * @param base - The current values (not changed).
 * @param patch - The untrusted values.
 * @param path - Where we are, for messages.
 * @returns The merged values, or what is wrong.
 */
function fold(base: unknown, patch: Record<string, unknown>, path: string): McpParsed<Record<string, unknown>> {
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [key, value] of Object.entries(patch)) {
    const where = path ? `${path}.${key}` : key
    if (!Object.hasOwn(out, key)) return { ok: false, message: `unknown setting "${where}"` }
    const current = out[key]
    if (isObj(current)) {
      if (!isObj(value)) return { ok: false, message: `"${where}" must be an object` }
      const inner = fold(current, value, where)
      if (!inner.ok) return inner
      out[key] = inner.value
    } else if (Array.isArray(current)) {
      if (!Array.isArray(value)) return { ok: false, message: `"${where}" must be a list` }
      out[key] = value
    } else if (current === null || current === undefined) {
      return { ok: false, message: `"${where}" cannot be set here (use the app)` }
    } else if (typeof current === "number") {
      if (typeof value !== "number" || !Number.isFinite(value))
        return { ok: false, message: `"${where}" must be a number` }
      out[key] = value
    } else if (typeof value !== typeof current) {
      return { ok: false, message: `"${where}" must be a ${typeof current}` }
    } else out[key] = value
  }
  return { ok: true, value: out }
}

/**
 * Checks a partial `EditSettings` from outside and merges it over a photo's settings. The result still goes through
 * `applyPartialSettings` (which drops unknown keys and clamps every slider to its range).
 * @param current - The photo's current settings.
 * @param patch - The untrusted partial settings.
 * @returns A partial to hand to `applyPartialSettings`, or what is wrong.
 */
export function checkSettingsPatch(
  current: EditSettings,
  patch: Record<string, unknown>
): McpParsed<Partial<EditSettings>> {
  // Shape from the defaults (a photo's own settings may lack fields an older build did not have).
  const folded = fold(createDefaultEditSettings(), patch, "")
  if (!folded.ok) return folded
  // Only the keys the caller named, merged over what the photo has now.
  const out: Record<string, unknown> = {}
  const own = current as unknown as Record<string, unknown>
  for (const key of Object.keys(patch)) {
    const value = folded.value[key]
    const had = own[key]
    out[key] = isObj(value) && isObj(had) ? mergeOver(had, value, patch[key]) : value
  }
  return { ok: true, value: out as Partial<EditSettings> }
}

/**
 * The photo's own nested values with only the keys the caller gave replaced (recursively).
 * @param had - What the photo has.
 * @param folded - The checked patch merged over the defaults.
 * @param given - The patch as given.
 * @returns The merged object.
 */
function mergeOver(had: Record<string, unknown>, folded: Record<string, unknown>, given: unknown): unknown {
  if (!isObj(given)) return folded
  const out: Record<string, unknown> = { ...had }
  for (const key of Object.keys(given)) {
    const f = folded[key]
    out[key] = isObj(f) && isObj(had[key]) ? mergeOver(had[key] as Record<string, unknown>, f, given[key]) : f
  }
  return out
}
