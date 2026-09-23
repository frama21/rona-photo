/**
 * Menu building blocks shared by DropdownMenu and ContextMenu (Base UI's context menu is the same Menu parts with a
 * different root and trigger). Kept in one place so both menus look and behave the same (WP-2.3).
 */
import * as React from "react"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { Check, ChevronRight, Circle } from "lucide-react"

import { cn } from "../lib/cn"

const POPUP =
  "z-600 min-w-32 overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-e1 outline-none animate-fade-in"
const ITEM =
  "relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none pointer-coarse:min-h-11 data-highlighted:bg-surface-hover data-highlighted:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"

type PopupProps = Omit<React.ComponentPropsWithoutRef<typeof MenuPrimitive.Popup>, "children"> & {
  side?: React.ComponentPropsWithoutRef<typeof MenuPrimitive.Positioner>["side"]
  align?: React.ComponentPropsWithoutRef<typeof MenuPrimitive.Positioner>["align"]
  sideOffset?: number
  children?: React.ReactNode
}

/** Portal → Positioner → Popup, with the placement props Radix menus took on their content. */
const MenuContent = React.forwardRef<HTMLDivElement, PopupProps>(
  ({ className, side, align, sideOffset = 4, children, ...props }, ref) => (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner side={side} align={align} sideOffset={sideOffset} className="z-600">
        <MenuPrimitive.Popup ref={ref} className={cn(POPUP, className)} {...props}>
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
)
MenuContent.displayName = "MenuContent"

type ItemProps = React.ComponentPropsWithoutRef<typeof MenuPrimitive.Item> & {
  inset?: boolean
  /** v1.x name for the activation callback; runs after `onClick`. */
  onSelect?: (event: React.MouseEvent) => void
}

const MenuItem = React.forwardRef<HTMLDivElement, ItemProps>(
  ({ className, inset, onSelect, onClick, ...props }, ref) => (
    <MenuPrimitive.Item
      ref={ref}
      className={cn(ITEM, inset && "pl-8", className)}
      onClick={event => {
        onClick?.(event)
        onSelect?.(event)
      }}
      {...props}
    />
  )
)
MenuItem.displayName = "MenuItem"

const MenuCheckboxItem = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof MenuPrimitive.CheckboxItem>
>(({ className, children, ...props }, ref) => (
  <MenuPrimitive.CheckboxItem ref={ref} className={cn(ITEM, "pl-8", className)} {...props}>
    <span className="absolute left-2 flex size-3.5 items-center justify-center">
      <MenuPrimitive.CheckboxItemIndicator>
        <Check className="size-4" aria-hidden="true" />
      </MenuPrimitive.CheckboxItemIndicator>
    </span>
    {children}
  </MenuPrimitive.CheckboxItem>
))
MenuCheckboxItem.displayName = "MenuCheckboxItem"

const MenuRadioItem = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof MenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
  <MenuPrimitive.RadioItem ref={ref} className={cn(ITEM, "pl-8", className)} {...props}>
    <span className="absolute left-2 flex size-3.5 items-center justify-center">
      <MenuPrimitive.RadioItemIndicator>
        <Circle className="size-2 fill-current" aria-hidden="true" />
      </MenuPrimitive.RadioItemIndicator>
    </span>
    {children}
  </MenuPrimitive.RadioItem>
))
MenuRadioItem.displayName = "MenuRadioItem"

/** A section heading. Not Base UI's GroupLabel: that one must sit inside a group, while LUMEN's menus use it standalone. */
const MenuLabel = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement> & { inset?: boolean }>(
  ({ className, inset, ...props }, ref) => (
    <div
      ref={ref}
      role="presentation"
      className={cn("px-2 py-1.5 text-xs font-medium text-muted-foreground", inset && "pl-8", className)}
      {...props}
    />
  )
)
MenuLabel.displayName = "MenuLabel"

const MenuSeparator = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof MenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <MenuPrimitive.Separator ref={ref} className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />
))
MenuSeparator.displayName = "MenuSeparator"

function MenuShortcut({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("ml-auto text-xs tracking-widest text-muted-foreground", className)} {...props} />
}
MenuShortcut.displayName = "MenuShortcut"

const MenuSubTrigger = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof MenuPrimitive.SubmenuTrigger> & { inset?: boolean }
>(({ className, inset, children, ...props }, ref) => (
  <MenuPrimitive.SubmenuTrigger
    ref={ref}
    className={cn(ITEM, "data-popup-open:bg-surface-hover", inset && "pl-8", className)}
    {...props}
  >
    {children}
    <ChevronRight className="ml-auto" aria-hidden="true" />
  </MenuPrimitive.SubmenuTrigger>
))
MenuSubTrigger.displayName = "MenuSubTrigger"

/** A submenu's popup opens to the side of its trigger. */
const MenuSubContent = React.forwardRef<HTMLDivElement, PopupProps>((props, ref) => (
  <MenuContent ref={ref} sideOffset={0} {...props} />
))
MenuSubContent.displayName = "MenuSubContent"

const MenuGroup = MenuPrimitive.Group
const MenuPortal = MenuPrimitive.Portal
const MenuSub = MenuPrimitive.SubmenuRoot
const MenuRadioGroup = MenuPrimitive.RadioGroup

export {
  MenuContent,
  MenuItem,
  MenuCheckboxItem,
  MenuRadioItem,
  MenuLabel,
  MenuSeparator,
  MenuShortcut,
  MenuSubTrigger,
  MenuSubContent,
  MenuGroup,
  MenuPortal,
  MenuSub,
  MenuRadioGroup
}
