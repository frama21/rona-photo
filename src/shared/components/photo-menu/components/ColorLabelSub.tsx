import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import { ColorLabelDot } from "@/shared/components/rating"
import {
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from "@/shared/components/ui"
import { LABEL_MENU } from "../constants/photo-menu-items.constants"
import type { TargetIdsProps } from "../types/photo-menu-items.types"

/** Colour label submenu. */
export function ColorLabelSub({ targetIds }: Readonly<TargetIdsProps>) {
  const t = useT()
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>{t("common.color-label")}</ContextMenuSubTrigger>
      <ContextMenuSubContent>
        {LABEL_MENU.map(l => (
          <ContextMenuItem
            key={l.value}
            onSelect={() => useAppStore.getState().catalog.setColorLabel(targetIds(), l.value)}
          >
            <span className="flex items-center gap-2">
              <ColorLabelDot label={l.value} size={8} />
              {t(l.labelKey)}
            </span>
          </ContextMenuItem>
        ))}
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
