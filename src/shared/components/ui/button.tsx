import * as React from "react"
import { Loader2 } from "lucide-react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cn } from "@/shared/helpers/cn.helper"
import { buttonVariants } from "./constants/button.constant"
import type { ButtonProps } from "./types/button.types"

/**
 * Base UI `Button`: a native <button> by default; compose onto another element with `render` (never `asChild`,
 * ADR-0006) and set `nativeButton={false}` when that element is not a <button>. `loading` marks it busy.
 */
const Button = React.forwardRef<HTMLElement, ButtonProps>(
  ({ className, variant, size, loading = false, disabled, children, ...props }, ref) => (
    <ButtonPrimitive
      ref={ref}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      // A button that turns busy while focused must not drop focus.
      focusableWhenDisabled={loading || undefined}
      className={cn(
        buttonVariants({ variant, size }),
        loading && "pointer-events-none [&>svg:not([data-spinner])]:hidden",
        className
      )}
      {...props}
    >
      {loading && <Loader2 data-spinner className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
      {children}
    </ButtonPrimitive>
  )
)
Button.displayName = "Button"

export { Button }
