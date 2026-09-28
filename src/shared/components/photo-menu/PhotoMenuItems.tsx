/**
 * Shared right-click menu body for a photo, used by the Library grid and the
 * Develop viewer so both offer the SAME actions. Callers toggle the two
 * context-specific entries:
 *   - `onEditInDevelop` shows "Edit in Develop" (Library only — hidden in Develop)
 *   - `onEnhance` shows "Enhancement" (Develop only; RAW files only)
 * Composition only: each entry is its own component in `components/`.
 */
import { ContextMenuContent, ContextMenuSeparator } from "@/shared/components/ui"
import { AddToCollectionSub } from "./components/AddToCollectionSub"
import { ColorLabelSub } from "./components/ColorLabelSub"
import { EditInDevelopItem } from "./components/EditInDevelopItem"
import { EnhanceMenuItem } from "./components/EnhanceMenuItem"
import { FlagSub } from "./components/FlagSub"
import { MoveSub } from "./components/MoveSub"
import { RatingSub } from "./components/RatingSub"
import { RemoveItems } from "./components/RemoveItems"
import { SyncSettingsItem } from "./components/SyncSettingsItem"
import type { PhotoMenuItemsProps } from "./types/photo-menu-items.types"

export function PhotoMenuItems({
  image,
  targetIds,
  onEditInDevelop,
  onEnhance,
  onMove
}: Readonly<PhotoMenuItemsProps>) {
  return (
    <ContextMenuContent className="w-56">
      {onEditInDevelop ? <EditInDevelopItem onSelect={onEditInDevelop} /> : null}
      {onEnhance ? <EnhanceMenuItem targetIds={targetIds} onEnhance={onEnhance} /> : null}
      <RatingSub targetIds={targetIds} />
      <ColorLabelSub targetIds={targetIds} />
      <FlagSub targetIds={targetIds} />
      {onMove ? <MoveSub onMove={onMove} /> : null}
      <AddToCollectionSub targetIds={targetIds} />
      <SyncSettingsItem />
      <ContextMenuSeparator />
      <RemoveItems image={image} targetIds={targetIds} />
    </ContextMenuContent>
  )
}
