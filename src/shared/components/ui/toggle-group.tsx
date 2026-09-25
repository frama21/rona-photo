import * as React from "react"
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group"
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle"
import { type VariantProps } from "class-variance-authority"

import { cn } from "@/shared/helpers/cn.helper"
import { toggleVariants } from "./toggle"

const ToggleGroupContext = React.createContext<VariantProps<typeof toggleVariants>>({
  variant: "default",
  size: "default"
})

type GroupProps = Omit<
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive>,
  "value" | "defaultValue" | "onValueChange" | "multiple"
> &
  VariantProps<typeof toggleVariants> &
  (
    | { type: "single"; value?: string; defaultValue?: string; onValueChange?: (value: string) => void }
    | { type: "multiple"; value?: string[]; defaultValue?: string[]; onValueChange?: (value: string[]) => void }
  )

/**
 * Keeps the v1.x call shape (`type`, string value for single mode, `onValueChange("")` when the pressed item is
 * released) on top of Base UI's array-valued group, so screens migrate without edits. Single mode only reports a
 * change when an item is pressed or released, as Radix did.
 */
const ToggleGroup = React.forwardRef<HTMLDivElement, GroupProps>(
  ({ className, variant, size, children, type, value, defaultValue, onValueChange, ...props }, ref) => {
    const single = type === "single"
    /**
     * Normalises Radix-style single/multiple values to Base UI's array form.
     * @param v - A value, a list of values, or undefined.
     * @returns The values as an array, or undefined.
     */
    const toArray = (v: string | string[] | undefined) =>
      v === undefined ? undefined : Array.isArray(v) ? v : v === "" ? [] : [v]
    return (
      <ToggleGroupPrimitive
        ref={ref}
        multiple={!single}
        value={toArray(value)}
        defaultValue={toArray(defaultValue)}
        onValueChange={next => {
          if (!onValueChange) return
          if (single) (onValueChange as (v: string) => void)(next[0] ?? "")
          else (onValueChange as (v: string[]) => void)(next)
        }}
        className={cn("flex items-center justify-center gap-1", className)}
        {...props}
      >
        <ToggleGroupContext.Provider value={{ variant, size }}>{children}</ToggleGroupContext.Provider>
      </ToggleGroupPrimitive>
    )
  }
)
ToggleGroup.displayName = "ToggleGroup"

const ToggleGroupItem = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof TogglePrimitive> & VariantProps<typeof toggleVariants>
>(({ className, children, variant, size, ...props }, ref) => {
  const context = React.useContext(ToggleGroupContext)
  return (
    <TogglePrimitive
      ref={ref}
      className={cn(
        toggleVariants({ variant: context.variant ?? variant, size: context.size ?? size }),
        className
      )}
      {...props}
    >
      {children}
    </TogglePrimitive>
  )
})
ToggleGroupItem.displayName = "ToggleGroupItem"

export { ToggleGroup, ToggleGroupItem }
