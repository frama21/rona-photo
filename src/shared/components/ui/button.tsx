import * as React from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cn } from "@/shared/helpers/cn.helper"
import { buttonVariants } from "./constants/button.constant"
import type { ButtonProps } from "./types/button.types"

/**
 * Base UI `Button`: a native <button> by default; compose onto another element with `render` (never `asChild`,
 * ADR-0006) and set `nativeButton={false}` when that element is not a <button>.
 */
const Button = React.forwardRef<HTMLElement, ButtonProps>(({ className, variant, size, ...props }, ref) => (
  <ButtonPrimitive ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
))
Button.displayName = "Button"

export { Button }
