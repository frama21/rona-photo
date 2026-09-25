/** Keyboard shortcut reference + rebinding dialog (UID §11.1, FR-SYS-003). */
import { useEffect, useState } from "react"
import { RotateCcw } from "lucide-react"
import { useAppStore } from "@/app/stores"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Kbd,
  ScrollArea
} from "@/shared/components/ui"
import {
  SHORTCUTS,
  effectiveShortcut,
  findShortcutConflict,
  type ShortcutAction,
  type ShortcutDef
} from "@/app/config/shortcuts.config"
import { announce } from "@/shared/components/a11y"
import { cn } from "@/shared/helpers/cn.helper"
import { useT, type MessageKey } from "@/shared/i18n"

// Apple keyboards show ⌘/⌥. `navigator.platform` is deprecated; the user agent carries the same hint everywhere.
const IS_MAC = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.userAgent)

const GROUPS: Array<{ titleKey: MessageKey; actions: ShortcutAction[] }> = [
  {
    titleKey: "shortcuts.group.views",
    actions: [
      "gridView",
      "developView",
      "loupeView",
      "fullscreen",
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

/**
 * Display text for a key (arrows as symbols, Space spelled out).
 * @param key - The KeyboardEvent key.
 * @returns The label.
 */
function keyLabel(key: string): string {
  switch (key) {
    case "ArrowLeft":
      return "←"
    case "ArrowRight":
      return "→"
    case "ArrowUp":
      return "↑"
    case "ArrowDown":
      return "↓"
    case " ":
      return "Space"
    default:
      return key.length === 1 ? key.toUpperCase() : key
  }
}

function ShortcutKeys({ def }: { def: ShortcutDef }) {
  const t = useT()

  return (
    <span className="flex items-center gap-1">
      {def.ctrlOrCmd && <Kbd>{IS_MAC ? "⌘" : "Ctrl"}</Kbd>}
      {def.shift && <Kbd>⇧</Kbd>}
      {def.alt && <Kbd>{IS_MAC ? "⌥" : "Alt"}</Kbd>}
      <Kbd>{keyLabel(def.key)}</Kbd>
      {def.altKeys?.map(k => (
        <span key={k} className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">{t("shortcuts.shortcuts-help-dialog.or")}</span>
          <Kbd>{keyLabel(k)}</Kbd>
        </span>
      ))}
    </span>
  )
}

export function ShortcutsHelpDialog() {
  const t = useT()

  const open = useAppStore(s => s.ui.shortcutsHelpOpen)
  const setOpen = useAppStore(s => s.ui.setShortcutsHelpOpen)
  const overrides = useAppStore(s => s.ui.shortcutOverrides)
  const setShortcutOverride = useAppStore(s => s.ui.setShortcutOverride)
  const resetShortcutOverrides = useAppStore(s => s.ui.resetShortcutOverrides)

  const [capturing, setCapturing] = useState<ShortcutAction | null>(null)
  const [conflict, setConflict] = useState<string | null>(null)
  const hasOverrides = Object.keys(overrides).length > 0

  // While rebinding, capture the next key combo. Capture phase + stopPropagation
  // so the global dispatcher never fires the key we're binding.
  useEffect(() => {
    if (!capturing) return
    /**
     * Records the next key combination as the new binding (Escape cancels).
     * @param e - The keyboard event.
     */
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === "Escape") {
        setCapturing(null)
        return
      }
      if (["Shift", "Control", "Meta", "Alt"].includes(e.key)) return // wait for a real key
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      const binding = {
        key,
        ctrlOrCmd: e.metaKey || e.ctrlKey || undefined,
        shift: e.shiftKey || undefined,
        alt: e.altKey || undefined
      }
      // A binding another shortcut already uses is refused, and says so (SRS-CTL-017).
      const other = findShortcutConflict(capturing, binding, useAppStore.getState().ui.shortcutOverrides)
      if (other) {
        const message = t("shortcuts.shortcuts-help-dialog.conflict", {
          action: t(`shortcuts.action.${capturing}`),
          other: t(`shortcuts.action.${other}`)
        })
        setConflict(message)
        announce(message, "assertive")
      } else {
        setConflict(null)
        setShortcutOverride(capturing, binding)
      }
      setCapturing(null)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [capturing, setShortcutOverride, t])

  return (
    <Dialog
      open={open}
      onOpenChange={o => {
        if (!o) setCapturing(null)
        setOpen(o)
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("shortcuts.shortcuts-help-dialog.keyboard-shortcuts")}</DialogTitle>
          <DialogDescription>{t("shortcuts.shortcuts-help-dialog.click-a-shortcut-to")}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh] pr-3">
          <div className="space-y-5">
            {GROUPS.map(group => (
              <section key={group.titleKey} aria-label={t(group.titleKey)}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t(group.titleKey)}
                </h3>
                <ul className="space-y-1">
                  {group.actions.map(action => {
                    const def: ShortcutDef = effectiveShortcut(SHORTCUTS[action], overrides[action])
                    const custom = !!overrides[action]
                    const isCapturing = capturing === action
                    return (
                      <li key={action} className="flex items-center justify-between gap-4 text-sm">
                        <span className="text-foreground">
                          {t(`shortcuts.action.${action}`)}
                          {def.context && (
                            <span className="ml-1.5 text-xs text-muted-foreground">
                              ({def.context === "develop" ? t("common.develop") : t("shell.top-navbar.library")})
                            </span>
                          )}
                          {custom && (
                            <span className="ml-1.5 text-xs text-primary">
                              {t("shortcuts.shortcuts-help-dialog.custom")}
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCapturing(isCapturing ? null : action)}
                          className={cn(
                            "rounded px-1.5 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isCapturing ? "ring-2 ring-selection" : "hover:bg-surface-hover"
                          )}
                          aria-label={t("shortcuts.shortcuts-help-dialog.rebind", {
                            action: t(`shortcuts.action.${action}`)
                          })}
                        >
                          {isCapturing ? (
                            <span className="text-xs italic text-muted-foreground">
                              {t("shortcuts.shortcuts-help-dialog.press-keys-esc")}
                            </span>
                          ) : (
                            <ShortcutKeys def={def} />
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        </ScrollArea>
        {conflict && (
          <p role="alert" className="text-xs text-danger">
            {conflict}
          </p>
        )}
        {hasOverrides && (
          <div className="flex justify-end border-t border-panel-border pt-3">
            <Button variant="outline" size="sm" onClick={() => resetShortcutOverrides()}>
              <RotateCcw aria-hidden className="mr-1.5 size-3.5" />
              {t("shortcuts.shortcuts-help-dialog.reset-shortcuts-to-defaults")}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
