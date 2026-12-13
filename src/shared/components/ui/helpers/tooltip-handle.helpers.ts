import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { ICON_TIP } from "../constants/tooltip.constants"
import type { TipPayload } from "../types/tooltip.types"

/**
 * The one handle for every IconTooltip: a single Tooltip root (`SharedTooltip`) serves all the triggers.
 * @returns The shared handle, created on first use.
 */
export function iconTipHandle() {
  ICON_TIP.handle ??= TooltipPrimitive.createHandle<TipPayload>()
  return ICON_TIP.handle
}
