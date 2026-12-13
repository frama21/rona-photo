import * as React from "react"
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle"
import type { VariantProps } from "class-variance-authority"
import { cn } from "@/shared/helpers/cn.helpers"
import { toggleVariants } from "./constants/toggle.constants"

const Toggle = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof TogglePrimitive> & VariantProps<typeof toggleVariants>
>(({ className, variant, size, ...props }, ref) => (
  <TogglePrimitive ref={ref} className={cn(toggleVariants({ variant, size }), className)} {...props} />
))
Toggle.displayName = "Toggle"

export { Toggle, toggleVariants }
