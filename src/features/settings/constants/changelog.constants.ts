import type { MessageKey } from "@/shared/i18n"
import changelog from "../../../../CHANGELOG.md?raw"

/** The project's CHANGELOG.md, bundled as text. */
export const CHANGELOG_RAW: string = changelog

/** Chip colours per Keep a Changelog group; anything else gets the muted style. */
export const GROUP_STYLE: Record<string, string> = {
  Added: "bg-accent-soft text-accent-on-soft",
  Changed: "bg-accent-soft text-accent-on-soft",
  Fixed: "bg-accent-soft text-accent-on-soft",
  Security: "bg-status-error/15 text-status-error"
}
export const GROUP_STYLE_FALLBACK = "bg-surface-raised text-muted-foreground"

/** i18n key of each Keep a Changelog group's label (the CHANGELOG itself stays English). */
export const GROUP_LABEL_KEY: Record<string, MessageKey> = {
  Added: "settings.changelog.group-added",
  Changed: "settings.changelog.group-changed",
  Fixed: "settings.changelog.group-fixed",
  Security: "settings.changelog.group-security"
}

/** A first guess at a release card's height (px) until it is measured. */
export const RELEASE_ESTIMATE = 220

/** The React keys handed out to parsed changelog nodes (by node identity), and the last one given. */
export const NODE_KEYS = { ids: new WeakMap<object, number>(), last: 0 }
