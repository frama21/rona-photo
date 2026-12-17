import * as React from "react"
import { X } from "lucide-react"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { Button } from "./Button"
import type { ToastItem, ToastPosition } from "./types"
import { dismissToast, getSnapshot, subscribe } from "./services"
import { toastIcons } from "./constants"

function ToastCard({ item, leaving = false }: Readonly<{ item: ToastItem; leaving?: boolean }>) {
  const t = useT()

  // Hovering or focusing a toast pauses its countdown (WCAG 2.2.1); leaving restarts it.
  const [paused, setPaused] = React.useState(false)
  React.useEffect(() => {
    if (item.duration <= 0 || paused) return
    const timer = window.setTimeout(() => dismissToast(item.id), item.duration)
    return () => window.clearTimeout(timer)
  }, [item.id, item.duration, paused])

  const { Icon, tone } = toastIcons[item.type]
  return (
    <div
      data-toast-id={item.id}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(
        "pointer-events-auto flex w-[min(20rem,calc(100vw-2rem))] items-start gap-2.5 rounded-lg border bg-popover p-3 text-popover-foreground shadow-lg",
        leaving ? "animate-toast-out" : "animate-toast-in"
      )}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-5 font-medium">{item.title}</p>
        {item.description ? <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p> : null}
        {item.action ? (
          <Button
            variant="tonal"
            color="accent"
            size="small"
            className="mt-2"
            onClick={() => {
              item.action?.onClick()
              dismissToast(item.id)
            }}
          >
            {item.action.label}
          </Button>
        ) : null}
      </div>
      <button
        type="button"
        aria-label={t("ui.toast.dismiss-notification")}
        onClick={() => dismissToast(item.id)}
        className="-my-0.5 -mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-(--dur-fast) hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:-my-3 pointer-coarse:-mr-3 pointer-coarse:size-11"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

/** Fixed bottom-right toast stack. Mount once at the app root. */
export function Toaster({ position }: Readonly<{ position?: ToastPosition }> = {}) {
  const t = useT()

  const items = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  // A dismissed toast stays mounted for its 200 ms exit animation, without receiving focus or a second dismissal.
  const [ghosts, setGhosts] = React.useState<ToastItem[]>([])
  const previous = React.useRef<ToastItem[]>(items)
  React.useEffect(() => {
    const gone = previous.current.filter(p => !items.some(i => i.id === p.id))
    previous.current = items
    if (gone.length === 0) return
    setGhosts(g => [...g, ...gone])
    // Not cleared on the next change: that would leave these ghosts, invisible, over the controls below them for good.
    window.setTimeout(() => setGhosts(g => g.filter(x => !gone.includes(x))), 200)
  }, [items])
  const shown = [
    ...items.map(item => ({ item, leaving: false })),
    ...ghosts.filter(g => !items.some(i => i.id === g.id)).map(item => ({ item, leaving: true }))
  ]

  // A toast must never be the only thing between the user and the control they just focused (SRS-A11-009, WCAG 2.4.11).
  // Toasts are transient and already announced, so one that would cover the focused element is dismissed.
  React.useEffect(() => {
    /**
     * Moves toasts out of the way when they would cover the element that just received focus (WCAG 2.4.11).
     * @param e - The focus event.
     */
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target
      if (!(target instanceof HTMLElement) || target.closest("[data-toast-id]")) return
      const f = target.getBoundingClientRect()
      document.querySelectorAll<HTMLElement>("[data-toast-id]").forEach(el => {
        const r = el.getBoundingClientRect()
        const overlaps = f.left < r.right && f.right > r.left && f.top < r.bottom && f.bottom > r.top
        if (overlaps) dismissToast(Number(el.dataset.toastId))
      })
    }
    document.addEventListener("focusin", onFocusIn)
    return () => document.removeEventListener("focusin", onFocusIn)
  }, [])

  return (
    <section
      aria-label={t("ui.toast.notifications")}
      // The position comes from `data-position` (globals.css): without one a phone gets bottom centre above the action
      // bar (never over the top bar or toolbar) and a desktop bottom right.
      data-toasts=""
      data-position={position}
      className="z-(--z-toast)"
    >
      {/* Two live regions that are always mounted (a live region inserted together with its text is announced
          unreliably): errors interrupt, everything else waits its turn. The cards inside are plain. */}
      {(["error", "polite"] as const).map(kind => (
        <div // NOSONAR: the role depends on the kind; <output> cannot be an alert
          key={kind}
          role={kind === "error" ? "alert" : "status"}
          aria-live={kind === "error" ? "assertive" : "polite"}
          aria-relevant="additions"
          className="flex flex-col gap-2 [align-items:inherit]"
        >
          {shown
            .filter(({ item }) => (item.type === "error") === (kind === "error"))
            .map(({ item, leaving }) => (
              <ToastCard key={item.id} item={item} leaving={leaving} />
            ))}
        </div>
      ))}
    </section>
  )
}
