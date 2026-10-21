import changelog from "../../../../CHANGELOG.md?raw"

/** The project's CHANGELOG.md, bundled as text. */
export const CHANGELOG_RAW: string = changelog

/** Chip colours per Keep a Changelog group; anything else gets the muted style. */
export const GROUP_STYLE: Record<string, string> = {
  Added: "bg-status-success/15 text-status-success",
  Changed: "bg-status-info/15 text-status-info",
  Fixed: "bg-status-warning/15 text-status-warning",
  Security: "bg-status-error/15 text-status-error"
}
export const GROUP_STYLE_FALLBACK = "bg-surface-raised text-muted-foreground"

/** A first guess at a release card's height (px) until it is measured. */
export const RELEASE_ESTIMATE = 220
