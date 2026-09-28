/**
 * Menu building blocks shared by DropdownMenu and ContextMenu (Base UI's context menu is the same Menu parts with a
 * different root and trigger). Kept in one place so both menus look and behave the same (WP-2.3).
 */

import * as React from "react"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { ChevronRight } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helper"
import { POPUP, ITEM } from "./constants/menu-parts.constant"
import type { PopupProps, ItemProps } from "./types/menu-parts.types"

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

/** A section heading. Not Base UI's GroupLabel: that one must sit inside a group, while LUMEN's menus use it standalone. */
const MenuLabel = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement> & { inset?: boolean }>(
  ({ className, inset, ...props }, ref) => (
    <div // NOSONAR: a text heading inside a menu, hidden from the menu's item semantics; not an image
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

function MenuShortcut({ className, ...props }: Readonly<React.HTMLAttributes<HTMLSpanElement>>) {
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

export { MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuShortcut, MenuSubTrigger, MenuSubContent }
export { MenuSub } from "./constants/menu-parts.constant"
