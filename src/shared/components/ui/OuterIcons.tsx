import type { ReactNode } from "react"
import { cn } from "@/shared/helpers/cn.helpers"

/** Markers outside a field's box, level with the box (not with its label or hint), 8 px away. Hidden from assistive tech. */
export function OuterIcons({
  prepend,
  append,
  className,
  children
}: Readonly<{ prepend?: ReactNode; append?: ReactNode; className?: string; children: ReactNode }>) {
  const marker = "flex shrink-0 items-center text-muted-foreground [&_svg]:size-4"
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {prepend ? (
        <span aria-hidden="true" className={marker}>
          {prepend}
        </span>
      ) : null}
      {children}
      {append ? (
        <span aria-hidden="true" className={marker}>
          {append}
        </span>
      ) : null}
    </div>
  )
}
