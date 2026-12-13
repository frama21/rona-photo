import * as React from "react"
import { Switch as SwitchPrimitive } from "@base-ui/react/switch"

import { cn } from "@/shared/helpers/cn.helpers"

const Switch = React.forwardRef<HTMLElement, React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>>(
  ({ className, ...props }, ref) => (
    <SwitchPrimitive.Root
      ref={ref}
      className={cn(
        "peer inline-flex h-5 w-9 pointer-coarse:h-7 pointer-coarse:w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-(--dur-base) focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-checked:bg-accent-fill data-unchecked:bg-border-strong",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-4 pointer-coarse:size-6 rounded-full bg-surface-raised transition-transform duration-(--dur-base) data-checked:translate-x-4 pointer-coarse:data-checked:translate-x-5 data-unchecked:translate-x-0" />
    </SwitchPrimitive.Root>
  )
)
Switch.displayName = "Switch"

export { Switch }
