import { MAX_PATH } from "../constants/catalog-ambiguity.constants"

/**
 * Shortens a long path in the middle, keeping the start and the file name.
 * @param path - The path.
 * @returns The path, cut with an ellipsis when long.
 */
export const middle = (path: string): string =>
  path.length <= MAX_PATH ? path : `${path.slice(0, 12)}…${path.slice(path.length - (MAX_PATH - 13))}`
