export function assert(condition: unknown, message = "Assertion failed"): asserts condition {
  if (!condition) throw new Error(message)
}

export function assertDefined<T>(value: T | null | undefined, message = "Value is not defined"): T {
  if (value === null || value === undefined) throw new Error(message)
  return value
}
