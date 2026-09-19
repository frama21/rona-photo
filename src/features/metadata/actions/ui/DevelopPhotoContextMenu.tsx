/**
 * Wraps the Develop viewer in the shared photo right-click menu (same actions as
 * Library, minus "Edit in Develop", plus "Enhancement"). The Enhancement dialog
 * itself is store-driven and mounted once per page.
 */
import type { ImageRecord } from "@engine/domain/image-record"
import { useAppStore } from "@shared/store"
import { ContextMenu, ContextMenuTrigger } from "@shared/ui"
import { PhotoMenuItems } from "./PhotoMenuItems"

export function DevelopPhotoContextMenu({
  image,
  children
}: {
  image: ImageRecord
  children: React.ReactElement
}) {
  const openEnhanceDialog = useAppStore(s => s.ui.openEnhanceDialog)

  // Develop edits one photo at a time.
  const targetIds = () => [image.id]

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={children}
        onPointerDown={e => {
          // Desktop right-click still opens the menu via onContextMenu. Suppress
          // the touch/pen long-press so it can't collide with the viewer's
          // own long-press quick-rating menu (double menu on mobile).
          if (e.pointerType !== "mouse") e.preventDefault()
        }}
      />
      <PhotoMenuItems image={image} targetIds={targetIds} onEnhance={() => openEnhanceDialog([image.id])} />
    </ContextMenu>
  )
}
