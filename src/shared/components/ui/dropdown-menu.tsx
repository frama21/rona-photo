import { Menu as MenuPrimitive } from "@base-ui/react/menu"

import { MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuShortcut } from "./menu-parts"

/** Base UI menu under the v1.x names (WP-2.3). Compose the trigger with `render`, never `asChild`. */
const DropdownMenu = MenuPrimitive.Root
const DropdownMenuTrigger = MenuPrimitive.Trigger

export {
  DropdownMenu,
  DropdownMenuTrigger,
  MenuContent as DropdownMenuContent,
  MenuItem as DropdownMenuItem,
  MenuLabel as DropdownMenuLabel,
  MenuSeparator as DropdownMenuSeparator,
  MenuShortcut as DropdownMenuShortcut
}
