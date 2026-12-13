import type { ShortcutAction } from "@/app/config/shortcuts.config"
import type { MessageKey } from "@/shared/i18n"

// Apple keyboards show ⌘/⌥. `navigator.platform` is deprecated; the user agent carries the same hint everywhere.
export const IS_MAC = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.userAgent)

/** The reference, grouped as in UID §11.1. */
export const GROUPS: Array<{ titleKey: MessageKey; actions: ShortcutAction[] }> = [
  {
    titleKey: "shortcuts.group.views",
    actions: [
      "gridView",
      "developView",
      "loupeView",
      "fullscreen",
      "shortcutsHelp",
      "lightsOut",
      "beforeAfter",
      "prevImage",
      "nextImage",
      "zoomIn",
      "zoomOut",
      "zoomFit"
    ]
  },
  {
    titleKey: "shortcuts.group.rating",
    actions: [
      "rate0",
      "rate1",
      "rate2",
      "rate3",
      "rate4",
      "rate5",
      "labelRed",
      "labelYellow",
      "labelGreen",
      "labelBlue",
      "labelPurple"
    ]
  },
  {
    titleKey: "shortcuts.group.flags",
    actions: ["flagPick", "flagReject", "flagUnflag"]
  },
  {
    titleKey: "shortcuts.group.editing",
    actions: ["undo", "redo", "selectAll", "deselect", "quickExport"]
  },
  {
    titleKey: "shortcuts.group.tools",
    actions: ["cropTool", "spotTool", "redEyeTool", "brushTool", "linearTool", "radialTool"]
  }
]
