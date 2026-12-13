import * as React from "react"

import { cn } from "@/shared/helpers/cn.helpers"

const Kbd = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(({ className, ...props }, ref) => (
  <kbd
    ref={ref}
    className={cn(
      "pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-surface-hover px-1.5 font-mono text-xs font-medium text-muted-foreground",
      className
    )}
    {...props}
  />
))
Kbd.displayName = "Kbd"

export { Kbd }
