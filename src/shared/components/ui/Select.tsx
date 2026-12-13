import * as React from "react"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import { Check, ChevronDown, ChevronUp } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helpers"
import { collectItems } from "./helpers/select.helpers"
import { splitFieldAddons } from "./helpers/field-addons.helpers"
import { OuterIcons } from "./OuterIcons"
import { Spinner } from "./Spinner"
import type { FieldAddonProps, FieldSize } from "./types/field-addons.types"
import type { RootProps } from "./types/select.types"

function Select({ children, onValueChange, items, ...props }: RootProps) {
  return (
    <SelectPrimitive.Root<string>
      items={items ?? collectItems(children, SelectItem)}
      // `null` only means "cleared"; no RONA select clears, so it is not forwarded.
      onValueChange={value => value != null && onValueChange?.(value)}
      {...props}
    >
      {children}
    </SelectPrimitive.Root>
  )
}

const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  Omit<React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>, "size"> &
    FieldAddonProps & { size?: FieldSize }
>(({ className, children, size = "small", ...all }, ref) => {
  const { addons, rest, outer } = splitFieldAddons(all)
  const marker = "flex shrink-0 items-center text-muted-foreground [&_svg]:size-4"
  const trigger = (
    <SelectPrimitive.Trigger
      ref={ref}
      aria-busy={addons.loading ? true : undefined}
      className={cn(
        size === "regular" ? "h-10" : "h-8",
        "flex pointer-coarse:h-11 w-full items-center justify-between gap-1 whitespace-nowrap rounded-md border border-border-strong bg-surface-2 px-3 py-1 text-sm transition-[color,background-color,border-color,scale] duration-(--dur-base) ease-out active:scale-[.98] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-placeholder:text-subtle [&>span]:line-clamp-1",
        !outer && typeof className === "string" && className
      )}
      {...rest}
    >
      {addons.prependInnerIcon ? (
        <span aria-hidden="true" className={cn(marker, "mr-1")}>
          {addons.prependInnerIcon}
        </span>
      ) : null}
      {children}
      {addons.loading ? (
        <span aria-hidden="true" className={marker}>
          <Spinner />
        </span>
      ) : addons.appendInnerIcon ? (
        <span aria-hidden="true" className={marker}>
          {addons.appendInnerIcon}
        </span>
      ) : null}
      <SelectPrimitive.Icon render={<ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden="true" />} />
    </SelectPrimitive.Trigger>
  )
  if (!outer) return trigger
  return (
    <OuterIcons
      prepend={addons.prependIcon}
      append={addons.appendIcon}
      className={typeof className === "string" ? className : undefined}
    >
      {trigger}
    </OuterIcons>
  )
})
SelectTrigger.displayName = "SelectTrigger"

const SelectScrollUpButton = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpArrow>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpArrow
    ref={ref}
    className={cn("flex cursor-default items-center justify-center py-1", className)}
    {...props}
  >
    <ChevronUp className="size-4" aria-hidden="true" />
  </SelectPrimitive.ScrollUpArrow>
))
SelectScrollUpButton.displayName = "SelectScrollUpButton"

const SelectScrollDownButton = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownArrow>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownArrow
    ref={ref}
    className={cn("flex cursor-default items-center justify-center py-1", className)}
    {...props}
  >
    <ChevronDown className="size-4" aria-hidden="true" />
  </SelectPrimitive.ScrollDownArrow>
))
SelectScrollDownButton.displayName = "SelectScrollDownButton"

const SelectContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Popup>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Positioner sideOffset={4} alignItemWithTrigger={false} className="z-(--z-popover)">
      <SelectPrimitive.Popup
        ref={ref}
        className={cn(
          "relative max-h-96 min-w-(--anchor-width) overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-e1 animate-fade-in",
          className
        )}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.List className="max-h-[inherit] overflow-y-auto p-1">{children}</SelectPrimitive.List>
        <SelectScrollDownButton />
      </SelectPrimitive.Popup>
    </SelectPrimitive.Positioner>
  </SelectPrimitive.Portal>
))
SelectContent.displayName = "SelectContent"

const SelectLabel = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.GroupLabel>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.GroupLabel
    ref={ref}
    className={cn("px-2 py-1.5 text-xs font-medium text-muted-foreground", className)}
    {...props}
  />
))
SelectLabel.displayName = "SelectLabel"

const SelectItem = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>>(
  ({ className, children, ...props }, ref) => (
    <SelectPrimitive.Item
      ref={ref}
      className={cn(
        "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none pointer-coarse:min-h-11 data-highlighted:bg-surface-hover data-highlighted:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Check className="size-4" aria-hidden="true" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  )
)
SelectItem.displayName = "SelectItem"

const SelectSeparator = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator ref={ref} className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />
))
SelectSeparator.displayName = "SelectSeparator"

export { SelectValue } from "./constants/select.constants"
export { Select, SelectTrigger, SelectContent, SelectItem }
