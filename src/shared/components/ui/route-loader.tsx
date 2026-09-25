import { cn } from "@/shared/helpers/cn.helper"
import { LumenMark } from "./lumen-mark"

/**
 * Full-area loading state (doc 03 §2.5): the mark fades in over a thin sweep line. Used for route/Suspense fallbacks and any panel that has
 * to wait on a chunk or a decode. `label` is announced to assistive tech.
 */
export function RouteLoader({ label = "Loading", className }: { label?: string; className?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cn("flex h-full flex-col items-center justify-center gap-4 bg-canvas", className)}
    >
      <LumenMark size={44} className="animate-iris" />
      <span className="relative h-0.5 w-28 overflow-hidden rounded-full bg-surface-hover">
        <span className="animate-meter absolute inset-y-0 left-0 w-2/5 rounded-full bg-primary" />
      </span>
    </div>
  )
}
