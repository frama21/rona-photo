import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "../lib/cn"

export type InputProps = React.ComponentPropsWithoutRef<typeof InputPrimitive>

const Input = React.forwardRef<HTMLInputElement, React.ComponentPropsWithoutRef<typeof InputPrimitive>>(
  ({ className, ...props }, ref) => (
    <InputPrimitive
      ref={ref}
      className={cn(
        "flex h-8 pointer-coarse:h-11 pointer-coarse:text-base w-full rounded-md border border-border-strong bg-transparent px-2.5 py-1 text-sm transition-colors duration-(--dur-base) placeholder:text-subtle file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
)
Input.displayName = "Input"

export { Input }
