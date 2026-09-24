import * as React from "react"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import { Check, ChevronDown, ChevronUp } from "lucide-react"

import { cn } from "../lib/cn"

interface ItemProps {
  value: string
  children?: React.ReactNode
  disabled?: boolean
}

/**
 * Base UI only shows an item's label in the trigger when it is given `items`; with none it prints the raw value. To
 * keep the v1.x call shape (labels live in the <SelectItem> children), read them from the element tree once per render.
 * @param children - The Select's children.
 * @param out - Accumulator for the recursion.
 * @returns Each item's value and label.
 */
function collectItems(children: React.ReactNode, out: Array<{ value: string; label: React.ReactNode }> = []) {
  React.Children.forEach(children, child => {
    if (!React.isValidElement<{ children?: React.ReactNode } & Partial<ItemProps>>(child)) return
    if (child.type === SelectItem && typeof child.props.value === "string")
      out.push({ value: child.props.value, label: child.props.children })
    else collectItems(child.props.children, out)
  })
  return out
}

type RootProps = Omit<React.ComponentPropsWithoutRef<typeof SelectPrimitive.Root<string>>, "onValueChange"> & {
  onValueChange?: (value: string) => void
}

function Select({ children, onValueChange, items, ...props }: RootProps) {
  return (
    <SelectPrimitive.Root<string>
      items={items ?? collectItems(children)}
      // `null` only means "cleared"; no LUMEN select clears, so it is not forwarded.
      onValueChange={value => value != null && onValueChange?.(value)}
      {...props}
    >
      {children}
    </SelectPrimitive.Root>
  )
}

const SelectGroup = SelectPrimitive.Group

const SelectValue = SelectPrimitive.Value

const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      "flex h-8 pointer-coarse:h-11 w-full items-center justify-between gap-1 whitespace-nowrap rounded-md border border-border-strong bg-transparent px-2.5 py-1 text-sm transition-colors duration-(--dur-base) focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-placeholder:text-subtle [&>span]:line-clamp-1",
      className
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon render={<ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden="true" />} />
  </SelectPrimitive.Trigger>
))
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
    <SelectPrimitive.Positioner sideOffset={4} alignItemWithTrigger={false} className="z-600">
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

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton
}
