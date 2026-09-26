import * as React from "react"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"

export type PopupProps = Omit<React.ComponentPropsWithoutRef<typeof MenuPrimitive.Popup>, "children"> & {
  side?: React.ComponentPropsWithoutRef<typeof MenuPrimitive.Positioner>["side"]
  align?: React.ComponentPropsWithoutRef<typeof MenuPrimitive.Positioner>["align"]
  sideOffset?: number
  children?: React.ReactNode
}

export type ItemProps = React.ComponentPropsWithoutRef<typeof MenuPrimitive.Item> & {
  inset?: boolean
  /** v1.x name for the activation callback; runs after `onClick`. */
  onSelect?: (event: React.MouseEvent) => void
}
