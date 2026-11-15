import { useSyncExternalStore } from "react"
import { getActionHud, subscribeActionHud } from "./services/action-hud.service"
import { usePhotoMarkHud } from "./hooks/use-photo-mark-hud.hook"

/**
 * A small pill at the bottom centre that confirms a quick action (rating, flag, label, undo) for about a second. Mount it
 * once at the app root. It is `aria-hidden`: screen readers get the same text through the announcer.
 * @returns The pill, or nothing.
 */
export function ActionHud() {
  usePhotoMarkHud()
  const hud = useSyncExternalStore(subscribeActionHud, getActionHud, getActionHud)
  if (!hud) return null
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--toast-lift,4.5rem)+env(safe-area-inset-bottom))] z-(--z-toast) flex justify-center md:bottom-12"
    >
      {/* Not keyed by message: rating or flagging in a row (a keyboard action done hundreds of times) only swaps the
          text; the entrance plays once, when the pill appears from nothing. */}
      <div className="animate-hud-in rounded-full border border-panel-border bg-toolbar/95 px-3.5 py-1.5 text-sm font-medium text-foreground shadow-e1">
        {hud.message}
      </div>
    </div>
  )
}
