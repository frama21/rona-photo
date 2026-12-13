import * as React from "react"
import { Spinner } from "./Spinner"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cn } from "@/shared/helpers/cn.helpers"
import { buttonVariants } from "./constants/button.constants"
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
      <span
        className={cn(
          "inline-flex min-w-0 max-w-full items-center justify-center gap-[inherit]",
          loading && "invisible"
        )}
      >
        {icon ?? (
          <>
            {prependIcon}
            {children}
            {appendIcon}
          </>
        )}
      </span>
      {loading && (
        <Spinner
          data-spinner
          className="absolute inset-0 m-auto border-[color-mix(in_srgb,currentColor_30%,transparent)] border-t-current"
        />
      )}
    </ButtonPrimitive>
  )
)
Button.displayName = "Button"

export { Button }
