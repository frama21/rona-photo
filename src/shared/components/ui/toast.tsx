import * as React from "react"
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react"

import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import { recordError } from "@/shared/services/error-log.service"
import { Button } from "./button"

type ToastType = "success" | "error" | "info" | "warning"

interface ToastOptions {
  type?: ToastType
  title: string
  description?: string
  /** Auto-dismiss delay in ms. Defaults to 4000 (UID §10.2); 0 keeps it until dismissed. */
  duration?: number
  /** One button next to the text (e.g. "Update now"); clicking it runs `onClick` and dismisses the toast. */
  action?: { label: string; onClick: () => void }
}

interface ToastItem {
  id: number
  type: ToastType
  title: string
  description?: string
  duration: number
  action?: ToastOptions["action"]
}

/* Module-level store (standalone, not coupled to any app store). */
let toastItems: ToastItem[] = []
let nextToastId = 0
const listeners = new Set<() => void>()

/** Notifies every subscriber that the toast list changed. */
function emitChange(): void {
  for (const listener of listeners) {
    listener()
  }
}

/**
 * Subscribes to toast changes (for useSyncExternalStore).
 * @param listener - Called on every change.
 * @returns The unsubscribe function.
 */
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The current toasts.
 * @returns The toast list.
 */
function getSnapshot(): ToastItem[] {
  return toastItems
}

/**
 * Show a toast. Returns its id for programmatic dismissal via dismissToast.
 * @param opts - Type, title, description, duration and optional action.
 * @returns The toast's id.
 */
export function toast(opts: ToastOptions): number {
  const id = ++nextToastId
  if (opts.type === "error") recordError(opts.description ? `${opts.title}: ${opts.description}` : opts.title)
  toastItems = [
    ...toastItems,
    {
      id,
      type: opts.type ?? "info",
      title: opts.title,
      description: opts.description,
      duration: opts.duration ?? 4000,
      action: opts.action
    }
  ]
  emitChange()
  return id
}

/**
 * Dismiss a toast by the id returned from toast().
 * @param id - The toast's id.
 */
export function dismissToast(id: number): void {
  if (!toastItems.some(item => item.id === id)) return
  toastItems = toastItems.filter(item => item.id !== id)
  emitChange()
}

const toastIcons: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 className="h-4 w-4 shrink-0 text-status-success" aria-hidden="true" />,
  error: <XCircle className="h-4 w-4 shrink-0 text-status-error" aria-hidden="true" />,
  info: <Info className="h-4 w-4 shrink-0 text-status-info" aria-hidden="true" />,
  warning: <AlertTriangle className="h-4 w-4 shrink-0 text-status-warning" aria-hidden="true" />
}

function ToastCard({ item, leaving = false }: { item: ToastItem; leaving?: boolean }) {
  const t = useT()

  React.useEffect(() => {
    if (item.duration <= 0) return
    const timer = window.setTimeout(() => dismissToast(item.id), item.duration)
    return () => window.clearTimeout(timer)
  }, [item.id, item.duration])

  return (
    <div
      role="status"
      data-toast-id={item.id}
      aria-live={item.type === "error" ? "assertive" : "polite"}
      className={cn(
        "pointer-events-auto flex w-[min(20rem,calc(100vw-2rem))] items-start gap-2.5 rounded-lg border bg-popover p-3 text-popover-foreground shadow-lg",
        leaving ? "animate-toast-out" : "animate-toast-in"
      )}
    >
      {toastIcons[item.type]}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-tight">{item.title}</p>
        {item.description ? <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p> : null}
        {item.action ? (
          <Button
            size="sm"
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
        className="shrink-0 rounded-sm text-muted-foreground opacity-70 transition-opacity duration-150 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

/** Fixed bottom-right toast stack. Mount once at the app root. */
export function Toaster() {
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
    const timer = window.setTimeout(() => setGhosts(g => g.filter(x => !gone.includes(x))), 200)
    return () => window.clearTimeout(timer)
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
    <div
      role="region"
      aria-label={t("ui.toast.notifications")}
      // Phones/tablets: top, under the navbar, so a toast never hides the bottom tool bar; desktop: bottom-right.
      className="pointer-events-none fixed inset-x-4 top-[calc(3.5rem+env(safe-area-inset-top))] z-800 flex flex-col items-center gap-2 md:inset-x-auto md:top-auto md:right-4 md:bottom-4 md:items-end"
    >
      {shown.map(({ item, leaving }) => (
        <ToastCard key={item.id} item={item} leaving={leaving} />
      ))}
    </div>
  )
}
