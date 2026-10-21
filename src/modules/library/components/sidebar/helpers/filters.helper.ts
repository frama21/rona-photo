import type { FilterState } from "@/app/stores"

/**
 * Whether any of the sidebar's own filters (rating, labels, flags, file type, hide rejected) is set. Search and the
 * collection are not part of the Filters section, so they do not count.
 * @param f - The catalog filter.
 * @returns True when "Reset filters" has something to reset.
 */
export function hasSidebarFilters(f: FilterState): boolean {
  return f.minRating > 0 || f.labels.length > 0 || f.flags.length > 0 || f.fileType !== "all" || f.hideRejected
}
