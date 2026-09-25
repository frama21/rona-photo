import * as React from "react"
import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"

import { cn } from "@/shared/helpers/cn.helper"

type SeparatorProps = React.ComponentPropsWithoutRef<typeof SeparatorPrimitive> & {
  /** Purely visual (default): hidden from assistive tech. */
  decorative?: boolean
}

const Separator = React.forwardRef<HTMLDivElement, SeparatorProps>(
  ({ className, orientation = "horizontal", decorative = true, ...props }, ref) => (
    <SeparatorPrimitive
      ref={ref}
      orientation={orientation}
      {...(decorative ? { role: "none", "aria-orientation": undefined } : {})}
      className={cn("shrink-0 bg-border", orientation === "horizontal" ? "h-px w-full" : "h-full w-px", className)}
      {...props}
    />
  )
)
Separator.displayName = "Separator"

export { Separator }
