import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import type { TipPayload } from "../types/tooltip.types"

export const Tooltip = TooltipPrimitive.Root

export const TooltipTrigger = TooltipPrimitive.Trigger

/** Holds the shared icon-tooltip handle once it has been created (see `iconTipHandle`). */
export const ICON_TIP: { handle?: ReturnType<typeof TooltipPrimitive.createHandle<TipPayload>> } = {}
