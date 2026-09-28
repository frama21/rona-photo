import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import {
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from "@/shared/components/ui"
import type { TargetIdsProps } from "../types/photo-menu-items.types"

/** Flag submenu: pick, unflagged, reject. */
export function FlagSub({ targetIds }: Readonly<TargetIdsProps>) {
  const t = useT()
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>{t("common.flag")}</ContextMenuSubTrigger>
      <ContextMenuSubContent>
        <ContextMenuItem onSelect={() => useAppStore.getState().catalog.setFlag(targetIds(), "pick")}>
          {t("common.pick")}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => useAppStore.getState().catalog.setFlag(targetIds(), "none")}>
          {t("common.unflagged")}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => useAppStore.getState().catalog.setFlag(targetIds(), "reject")}>
          {t("common.reject")}
        </ContextMenuItem>
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
