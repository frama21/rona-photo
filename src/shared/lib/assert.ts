/**
 * Throws when `condition` is falsy; narrows it for TypeScript otherwise.
 * @param condition - The value that must be truthy.
 * @param message - The error message.
 */
export function assert(condition: unknown, message = "Assertion failed"): asserts condition {
  if (!condition) throw new Error(message)
}

/**
 * Throws when `value` is null or undefined.
 * @param value - The value to check.
 * @param message - The error message.
 * @returns The value, typed as defined.
 */
export function assertDefined<T>(value: T | null | undefined, message = "Value is not defined"): T {
  if (value === null || value === undefined) throw new Error(message)
  return value
}
