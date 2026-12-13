import * as React from "react"
import type { ItemProps } from "@/shared/components/ui/types/select.types"

/**
 * Base UI only shows an item's label in the trigger when it is given `items`; with none it prints the raw value. To
 * keep the v1.x call shape (labels live in the <SelectItem> children), read them from the element tree once per render.
 * @param children - The Select's children.
 * @param itemType - The item component (`SelectItem`), passed in so this helper does not import the component file.
 * @param out - Accumulator for the recursion.
 * @returns Each item's value and label.
 */
export function collectItems(
  children: React.ReactNode,
  itemType: unknown,
  out: Array<{ value: string; label: React.ReactNode }> = []
) {
  React.Children.forEach(children, child => {
    if (!React.isValidElement<{ children?: React.ReactNode } & Partial<ItemProps>>(child)) return
    if (child.type === itemType && typeof child.props.value === "string")
      out.push({ value: child.props.value, label: child.props.children })
    else collectItems(child.props.children, itemType, out)
  })
  return out
}
