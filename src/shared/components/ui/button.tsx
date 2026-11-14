import * as React from "react"
import { Loader2 } from "lucide-react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cn } from "@/shared/helpers/cn.helper"
import { buttonVariants } from "./constants/button.constant"
import type { ButtonProps } from "./types/button.types"

/**
 * Base UI `Button`: a native <button> by default; compose onto another element with `render` (never `asChild`,
 * ADR-0006) and set `nativeButton={false}` when that element is not a <button>.
 */
const Button = React.forwardRef<HTMLElement, ButtonProps>(
  (
    {
      className,
      variant,
      color,
      size,
      block,
      icon,
      label,
      prependIcon,
      appendIcon,
      loading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => (
    <ButtonPrimitive
      ref={ref}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      // A button that turns busy while focused must not drop focus.
      focusableWhenDisabled={loading || undefined}
      aria-label={icon ? label : props["aria-label"]}
      className={cn(
        buttonVariants({ variant, color, size, block, iconOnly: icon ? true : false }),
        loading && "pointer-events-none",
        className
      )}
      {...props}
    >
      <span className={cn("inline-flex items-center justify-center gap-[inherit]", loading && "invisible")}>
        {icon ?? (
          <>
            {prependIcon}
            {children}
            {appendIcon}
          </>
        )}
      </span>
      {loading && <Loader2 data-spinner className="absolute size-4 animate-spin" aria-hidden="true" />}
    </ButtonPrimitive>
  )
)
Button.displayName = "Button"

export { Button }
