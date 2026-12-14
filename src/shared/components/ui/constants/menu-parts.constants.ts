import { Menu as MenuPrimitive } from "@base-ui/react/menu"

export const POPUP =
  "z-(--z-popover) min-w-32 overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-e1 outline-none animate-fade-in"

export const ITEM =
  "relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none pointer-coarse:min-h-11 data-highlighted:bg-surface-hover data-highlighted:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"

export const MenuSub = MenuPrimitive.SubmenuRoot
