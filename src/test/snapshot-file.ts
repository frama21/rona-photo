import { expect } from "bun:test"
import { existsSync, readFileSync, writeFileSync } from "node:fs"

/**
 * The text equals a committed file (what `toMatchFileSnapshot` did). A missing file or a different text fails;
 * `UPDATE_SNAPSHOTS=1` rewrites the file instead, so a recorded oracle never changes by accident.
 */
export function expectFile(text: string, file: string): void {
  if (process.env.UPDATE_SNAPSHOTS === "1") writeFileSync(file, text)
  expect(existsSync(file)).toBe(true)
  expect(text).toBe(readFileSync(file, "utf8"))
}
