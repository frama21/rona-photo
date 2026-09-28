import { ContextMenuItem } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { EditInDevelopItemProps } from "../types/photo-menu-items.types"

/** "Edit in Develop" (Library only). */
export function EditInDevelopItem({ onSelect }: Readonly<EditInDevelopItemProps>) {
  const t = useT()
  return <ContextMenuItem onSelect={onSelect}>{t("metadata.photo-menu-items.edit-in-develop")}</ContextMenuItem>
}
