import { cn } from "../lib/cn"
import { ApertureMark } from "./aperture-mark"

/**
 * Full-area loading state (Design.md §5): the aperture irises in over a thin
 * light-meter sweep. Used for route/Suspense fallbacks and any panel that has
 * to wait on a chunk or a decode. `label` is announced to assistive tech.
 */
export function RouteLoader({ label = "Loading", className }: { label?: string; className?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cn("flex h-full flex-col items-center justify-center gap-4 bg-canvas", className)}
    >
      <ApertureMark size={44} className="animate-iris text-foreground/85" />
      <span className="relative h-0.5 w-28 overflow-hidden rounded-full bg-muted">
        <span className="animate-meter absolute inset-y-0 left-0 w-2/5 rounded-full bg-primary" />
      </span>
    </div>
  )
}
