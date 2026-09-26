import * as React from "react"
import { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu"
import { MenuContent, MenuItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger } from "./menu-parts"
import { ContextMenu } from "./constants/context-menu.constant"

/**
 * Opens on right-click / long-press (Base UI) and, added here, from the keyboard: Shift+F10 or the Menu key on the
 * focused element (Base UI has no keyboard trigger — P0 spike, SRS-CTL-015). The menu is opened by dispatching the
 * `contextmenu` event at the centre of the focused element.
 */
const ContextMenuTrigger = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Trigger>
>(({ onKeyDown, ...props }, ref) => (
  <ContextMenuPrimitive.Trigger
    ref={ref}
    onKeyDown={event => {
      onKeyDown?.(event)
      if (event.defaultPrevented) return
      if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
        event.preventDefault()
        const target = event.target instanceof HTMLElement ? event.target : event.currentTarget
        const rect = target.getBoundingClientRect()
        target.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: rect.left + rect.width / 2,
            clientY: rect.top + rect.height / 2
          })
        )
      }
    }}
    {...props}
  />
))
ContextMenuTrigger.displayName = "ContextMenuTrigger"

export {
  ContextMenu,
  ContextMenuTrigger,
  MenuContent as ContextMenuContent,
  MenuItem as ContextMenuItem,
  MenuSeparator as ContextMenuSeparator,
  MenuSub as ContextMenuSub,
  MenuSubContent as ContextMenuSubContent,
  MenuSubTrigger as ContextMenuSubTrigger
}
